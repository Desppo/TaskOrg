const assert = require('node:assert/strict');
const { test } = require('node:test');
const { database, loadTypeScript } = require('./helpers.cjs');
const { migrateDatabase } = loadTypeScript('src/data/database.ts');
const {
  calendarRepository,
  eventRepository,
  inboxRepository,
  milestoneRepository,
  projectRepository,
  searchRepository,
  statsRepository,
  subtaskRepository,
  tagRepository,
  taskRepository,
} = loadTypeScript('src/data/repositories.ts');

async function setup(t) {
  const db = database();
  t.after(() => db.sqlite.close());
  await migrateDatabase(db);
  return db;
}

test('subtasks support creation, toggling, batch counts and cascade deletion', async (t) => {
  const db = await setup(t);
  await taskRepository.createForToday(db, 'Launch site', '2026-12-03');
  const [task] = await taskRepository.listToday(db, '2026-12-03');

  const s1 = await subtaskRepository.create(db, task.id, 'Buy domain');
  const [s2, s3] = await subtaskRepository.createMany(db, task.id, ['Configure DNS', 'Deploy build']);
  await subtaskRepository.toggle(db, s1.id);
  await subtaskRepository.rename(db, s2.id, 'Configure DNS records');

  const list = await subtaskRepository.listByTask(db, task.id);
  assert.equal(list.length, 3);
  assert.equal(list[0].completed, true);
  assert.equal(list[1].title, 'Configure DNS records');
  assert.equal(list[2].id, s3.id);

  const counts = await subtaskRepository.countByTaskIds(db, [task.id]);
  assert.deepEqual(counts[task.id], { completed: 1, total: 3 });

  await subtaskRepository.remove(db, s3.id);
  assert.equal((await subtaskRepository.listByTask(db, task.id)).length, 2);

  await taskRepository.remove(db, task.id);
  assert.equal((await subtaskRepository.listByTask(db, task.id)).length, 0);
});

test('tags deduplicate case-insensitively and map cleanly to tasks', async (t) => {
  const db = await setup(t);
  await taskRepository.createForToday(db, 'Call dentist', '2026-12-03');
  const [task] = await taskRepository.listToday(db, '2026-12-03');

  const first = await tagRepository.create(db, '#Salud', '#22C55E');
  const duplicate = await tagRepository.create(db, 'salud', '#EF4444');
  assert.equal(first.id, duplicate.id);

  const second = await tagRepository.create(db, 'Rápida', '#3B82F6');
  await tagRepository.setTaskTags(db, task.id, [first.id, second.id]);

  const byTask = await tagRepository.listByTaskIds(db, [task.id]);
  assert.equal(byTask[task.id].length, 2);

  await tagRepository.remove(db, first.id);
  const remaining = await tagRepository.listForTask(db, task.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, second.id);
});

test('calendar events CRUD works and merges with tasks in calendarRepository.listRange', async (t) => {
  const db = await setup(t);
  await taskRepository.createForToday(db, 'Prepare slides', '2026-12-05');

  const id = await eventRepository.create(db, {
    title: 'Product demo',
    description: 'Room B',
    date: '2026-12-05',
    startTime: '10:00',
    endTime: '11:30',
    allDay: false,
    color: '#8B5CF6',
  });

  const saved = await eventRepository.getById(db, id);
  assert.equal(saved.title, 'Product demo');
  assert.equal(saved.startTime, '10:00');
  assert.equal(saved.endTime, '11:30');
  assert.equal(saved.allDay, false);

  await eventRepository.update(db, id, {
    title: 'Company offsite',
    description: null,
    date: '2026-12-06',
    startTime: null,
    endTime: null,
    allDay: true,
    color: '#22C55E',
  });

  const items = await calendarRepository.listRange(db, '2026-12-01', '2026-12-10');
  assert.equal(items.length, 2);
  const eventItem = items.find((item) => item.kind === 'event');
  assert.equal(eventItem.title, 'Company offsite');
  assert.equal(eventItem.date, '2026-12-06');
  assert.equal(eventItem.allDay, true);

  await eventRepository.remove(db, id);
  assert.equal(await eventRepository.getById(db, id), null);
});

test('global search matches tasks, subtasks, projects, inbox and applies combined filters', async (t) => {
  const db = await setup(t);
  await projectRepository.create(db, 'Renovación cocina', ['Pendiente', 'Hecho'], { color: '#F97316', icon: 'home' });
  const [project] = await projectRepository.list(db);
  const detail = await projectRepository.getById(db, project.id);

  await taskRepository.createForToday(db, 'Pedir presupuesto muebles', '2026-12-03');
  const [task] = await taskRepository.listToday(db, '2026-12-03');
  await taskRepository.update(
    db,
    task.id,
    {
      title: task.title,
      notes: 'Comparar tres tiendas',
      dueDate: '2026-12-03',
      priority: 3,
      projectId: project.id,
      columnId: detail.columns[0].id,
      milestoneId: null,
      estimatedMinutes: 30,
    },
    'OPEN',
    null,
  );
  await subtaskRepository.create(db, task.id, 'Medir encimera');
  const tag = await tagRepository.create(db, 'casa', '#F97316');
  await tagRepository.setTaskTags(db, task.id, [tag.id]);
  await inboxRepository.create(db, 'Idea de iluminación para cocina');

  // Matches subtask text
  const bySubtask = await searchRepository.search(db, { query: 'encimera' });
  assert.equal(bySubtask.tasks.length, 1);
  assert.equal(bySubtask.tasks[0].id, task.id);
  assert.equal(bySubtask.tasks[0].projectName, 'Renovación cocina');

  // Matches projects and inbox
  const byText = await searchRepository.search(db, { query: 'cocina' });
  assert.equal(byText.projects.length, 1);
  assert.equal(byText.inbox.length, 1);

  // Filter by tag + priority without text query
  const byFilters = await searchRepository.search(db, { query: '', priority: 3, tagId: tag.id, dueFilter: 'WITH_DATE' });
  assert.equal(byFilters.tasks.length, 1);

  const mismatch = await searchRepository.search(db, { query: '', priority: 1, tagId: tag.id });
  assert.equal(mismatch.tasks.length, 0);
});

test('weekly stats calculate completions, streak, focused minutes and project progress', async (t) => {
  const db = await setup(t);
  await projectRepository.create(db, 'Portfolio', ['Todo', 'Done']);
  const [project] = await projectRepository.list(db);
  const detail = await projectRepository.getById(db, project.id);

  await projectRepository.createTask(db, project.id, detail.columns[0].id, 'Write bio');
  await projectRepository.createTask(db, project.id, detail.columns[0].id, 'Publish site');
  const updated = await projectRepository.getById(db, project.id);
  const [t1, t2] = updated.allTasks;

  await taskRepository.addFocusedMinutes(db, t1.id, 50);
  await taskRepository.setCompleted(db, t1.id, true, '2026-12-03');
  await taskRepository.createForToday(db, 'Yesterday task', '2026-12-02');
  const [yesterday] = await taskRepository.listToday(db, '2026-12-02');
  await taskRepository.setCompleted(db, yesterday.id, true, '2026-12-02');

  // Mark t2 as overdue
  await taskRepository.update(
    db,
    t2.id,
    {
      title: t2.title,
      notes: null,
      dueDate: '2026-12-01',
      priority: 2,
      projectId: project.id,
      columnId: detail.columns[0].id,
      milestoneId: null,
      estimatedMinutes: 40,
    },
    'OPEN',
    null,
  );

  const stats = await statsRepository.getWeeklyStats(db, '2026-12-03');
  assert.equal(stats.days.length, 7);
  assert.equal(stats.completedLast7Days, 2);
  assert.equal(stats.completedLast30Days, 2);
  assert.equal(stats.focusedMinutesTotal, 50);
  assert.equal(stats.currentStreakDays, 2);
  assert.equal(stats.openTasksCount, 1);
  assert.equal(stats.overdueTasksCount, 1);
  assert.equal(stats.projects.length, 1);
  assert.equal(stats.projects[0].completedTasks, 1);
  assert.equal(stats.projects[0].totalTasks, 2);
});

test('projectRepository.duplicateAsTemplate clones columns, milestones, tasks, subtasks and tags cleanly', async (t) => {
  const db = await setup(t);
  await projectRepository.create(db, 'Release Checklist', ['Backlog', 'Done'], { color: '#14B8A6', icon: 'rocket' });
  const [source] = await projectRepository.list(db);
  await projectRepository.updateMetadata(db, source.id, { description: 'Standard launch playbook' });
  await milestoneRepository.create(db, source.id, 'Go live', '2026-12-10');
  const [milestone] = await milestoneRepository.list(db, source.id);
  await milestoneRepository.toggle(db, milestone.id);

  const detail = await projectRepository.getById(db, source.id);
  await projectRepository.createTask(db, source.id, detail.columns[0].id, 'Tag release');
  const [task] = (await projectRepository.getById(db, source.id)).allTasks;
  await taskRepository.update(
    db,
    task.id,
    {
      title: 'Tag release',
      notes: 'Update changelog',
      dueDate: '2026-12-08',
      priority: 3,
      projectId: source.id,
      columnId: detail.columns[1].id,
      milestoneId: milestone.id,
      estimatedMinutes: 20,
    },
    'DONE',
    '2026-12-03',
  );
  await taskRepository.addFocusedMinutes(db, task.id, 15);
  const sub = await subtaskRepository.create(db, task.id, 'Run smoke tests');
  await subtaskRepository.toggle(db, sub.id);
  const tag = await tagRepository.create(db, 'release', '#14B8A6');
  await tagRepository.setTaskTags(db, task.id, [tag.id]);

  const clonedId = await projectRepository.duplicateAsTemplate(db, source.id, 'Release Q1', 7);
  const cloned = await projectRepository.getById(db, clonedId);
  assert.equal(cloned.name, 'Release Q1');
  assert.equal(cloned.description, 'Standard launch playbook');
  assert.equal(cloned.color, '#14B8A6');
  assert.equal(cloned.icon, 'rocket');
  assert.equal(cloned.columns.length, 2);
  assert.equal(cloned.allTasks.length, 1);

  const clonedTask = cloned.allTasks[0];
  assert.equal(clonedTask.status, 'OPEN');
  assert.equal(clonedTask.columnId, cloned.columns[0].id);
  assert.equal(clonedTask.dueDate, '2026-12-15');
  assert.equal(clonedTask.focusedMinutes, 0);
  assert.equal(clonedTask.estimatedMinutes, 20);

  const clonedMilestones = await milestoneRepository.list(db, clonedId);
  assert.equal(clonedMilestones.length, 1);
  assert.equal(clonedMilestones[0].completed, false);
  assert.equal(clonedMilestones[0].targetDate, '2026-12-17');
  assert.equal(clonedTask.milestoneId, clonedMilestones[0].id);

  const clonedSubs = await subtaskRepository.listByTask(db, clonedTask.id);
  assert.equal(clonedSubs.length, 1);
  assert.equal(clonedSubs[0].completed, false);

  const clonedTags = await tagRepository.listForTask(db, clonedTask.id);
  assert.equal(clonedTags.length, 1);
  assert.equal(clonedTags[0].id, tag.id);
});
