import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { GENERAL_AREA_ID } from './database';
import type {
  CalendarEvent,
  CalendarEventDraft,
  DailyCompletionPoint,
  InboxItem,
  ProjectProgressStat,
  ProjectSummary,
  SearchFilter,
  SearchResults,
  SearchTaskHit,
  Subtask,
  SubtaskProgress,
  Tag,
  TaskItem,
  WeeklyStats,
} from './types';

function now(): string {
  return new Date().toISOString();
}

function dateToKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map(Number);
  const d = new Date(parts[0] ?? 1970, (parts[1] ?? 1) - 1, (parts[2] ?? 1) + deltaDays, 12);
  return dateToKey(d);
}

// ─── Subtasks ────────────────────────────────────────────────────────────────

interface SubtaskRow {
  id: string;
  task_id: string;
  title: string;
  completed: number;
  position: number;
  created_at: string;
  updated_at: string;
}

function mapSubtask(row: SubtaskRow): Subtask {
  return {
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    completed: row.completed === 1,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const subtaskRepository = {
  async listByTask(db: SQLiteDatabase, taskId: string): Promise<Subtask[]> {
    const rows = await db.getAllAsync<SubtaskRow>(
      `SELECT id, task_id, title, completed, position, created_at, updated_at
       FROM task_subtasks
       WHERE task_id = ?
       ORDER BY position ASC, created_at ASC`,
      taskId,
    );
    return rows.map(mapSubtask);
  },

  async countByTaskIds(db: SQLiteDatabase, taskIds: string[]): Promise<Record<string, SubtaskProgress>> {
    if (taskIds.length === 0) return {};
    const placeholders = taskIds.map(() => '?').join(', ');
    const rows = await db.getAllAsync<{ task_id: string; completed: number; total: number }>(
      `SELECT task_id,
              SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed,
              COUNT(*) AS total
       FROM task_subtasks
       WHERE task_id IN (${placeholders})
       GROUP BY task_id`,
      ...taskIds,
    );
    const result: Record<string, SubtaskProgress> = {};
    for (const row of rows) {
      result[row.task_id] = { completed: Number(row.completed ?? 0), total: Number(row.total ?? 0) };
    }
    return result;
  },

  async create(db: SQLiteDatabase, taskId: string, title: string): Promise<Subtask> {
    const clean = title.trim();
    if (!clean) throw new Error('Subtask title cannot be empty');
    const id = Crypto.randomUUID();
    const timestamp = now();
    const posRow = await db.getFirstAsync<{ position: number }>(
      'SELECT COALESCE(MAX(position) + 1, 0) AS position FROM task_subtasks WHERE task_id = ?',
      taskId,
    );
    const position = posRow?.position ?? 0;
    await db.runAsync(
      `INSERT INTO task_subtasks (id, task_id, title, completed, position, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?)`,
      id,
      taskId,
      clean,
      position,
      timestamp,
      timestamp,
    );
    return {
      id,
      taskId,
      title: clean,
      completed: false,
      position,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  },

  async createMany(db: SQLiteDatabase, taskId: string, titles: string[]): Promise<Subtask[]> {
    const cleaned = titles.map((t) => t.trim()).filter(Boolean);
    if (cleaned.length === 0) return [];
    const created: Subtask[] = [];
    await db.withExclusiveTransactionAsync(async (tx) => {
      const posRow = await tx.getFirstAsync<{ position: number }>(
        'SELECT COALESCE(MAX(position) + 1, 0) AS position FROM task_subtasks WHERE task_id = ?',
        taskId,
      );
      let position = posRow?.position ?? 0;
      const timestamp = now();
      for (const title of cleaned) {
        const id = Crypto.randomUUID();
        await tx.runAsync(
          `INSERT INTO task_subtasks (id, task_id, title, completed, position, created_at, updated_at)
           VALUES (?, ?, ?, 0, ?, ?, ?)`,
          id,
          taskId,
          title,
          position,
          timestamp,
          timestamp,
        );
        created.push({
          id,
          taskId,
          title,
          completed: false,
          position,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        position += 1;
      }
    });
    return created;
  },

  async toggle(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync(
      'UPDATE task_subtasks SET completed = CASE WHEN completed = 0 THEN 1 ELSE 0 END, updated_at = ? WHERE id = ?',
      now(),
      id,
    );
  },

  async rename(db: SQLiteDatabase, id: string, title: string): Promise<void> {
    const clean = title.trim();
    if (!clean) return;
    await db.runAsync('UPDATE task_subtasks SET title = ?, updated_at = ? WHERE id = ?', clean, now(), id);
  },

  async remove(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('DELETE FROM task_subtasks WHERE id = ?', id);
  },
};

// ─── Tags ────────────────────────────────────────────────────────────────────

interface TagRow {
  id: string;
  name: string;
  color: string;
  created_at: string;
  updated_at: string;
}

function mapTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const tagRepository = {
  async list(db: SQLiteDatabase): Promise<Tag[]> {
    const rows = await db.getAllAsync<TagRow>(
      'SELECT id, name, color, created_at, updated_at FROM tags ORDER BY name COLLATE NOCASE ASC',
    );
    return rows.map(mapTag);
  },

  async create(db: SQLiteDatabase, name: string, color = '#6366F1'): Promise<Tag> {
    const clean = name.trim().replace(/^#+/, '');
    if (!clean) throw new Error('Tag name cannot be empty');
    const existing = await db.getFirstAsync<TagRow>(
      'SELECT id, name, color, created_at, updated_at FROM tags WHERE name = ? COLLATE NOCASE',
      clean,
    );
    if (existing) return mapTag(existing);
    const id = Crypto.randomUUID();
    const timestamp = now();
    await db.runAsync(
      'INSERT INTO tags (id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      id,
      clean,
      color,
      timestamp,
      timestamp,
    );
    return { id, name: clean, color, createdAt: timestamp, updatedAt: timestamp };
  },

  async update(db: SQLiteDatabase, id: string, name: string, color: string): Promise<void> {
    const clean = name.trim().replace(/^#+/, '');
    if (!clean) return;
    await db.runAsync(
      'UPDATE tags SET name = ?, color = ?, updated_at = ? WHERE id = ?',
      clean,
      color,
      now(),
      id,
    );
  },

  async remove(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('DELETE FROM tags WHERE id = ?', id);
  },

  async listForTask(db: SQLiteDatabase, taskId: string): Promise<Tag[]> {
    const rows = await db.getAllAsync<TagRow>(
      `SELECT t.id, t.name, t.color, t.created_at, t.updated_at
       FROM tags t
       JOIN task_tags tt ON tt.tag_id = t.id
       WHERE tt.task_id = ?
       ORDER BY t.name COLLATE NOCASE ASC`,
      taskId,
    );
    return rows.map(mapTag);
  },

  async listByTaskIds(db: SQLiteDatabase, taskIds: string[]): Promise<Record<string, Tag[]>> {
    if (taskIds.length === 0) return {};
    const placeholders = taskIds.map(() => '?').join(', ');
    const rows = await db.getAllAsync<TagRow & { task_id: string }>(
      `SELECT tt.task_id, t.id, t.name, t.color, t.created_at, t.updated_at
       FROM task_tags tt
       JOIN tags t ON t.id = tt.tag_id
       WHERE tt.task_id IN (${placeholders})
       ORDER BY t.name COLLATE NOCASE ASC`,
      ...taskIds,
    );
    const result: Record<string, Tag[]> = {};
    for (const row of rows) {
      const list = result[row.task_id] ?? [];
      list.push(mapTag(row));
      result[row.task_id] = list;
    }
    return result;
  },

  async setTaskTags(db: SQLiteDatabase, taskId: string, tagIds: string[]): Promise<void> {
    const unique = Array.from(new Set(tagIds));
    await db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('DELETE FROM task_tags WHERE task_id = ?', taskId);
      for (const tagId of unique) {
        await tx.runAsync('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)', taskId, tagId);
      }
    });
  },
};

// ─── Calendar Events ─────────────────────────────────────────────────────────

interface EventRow {
  id: string;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string;
  all_day: number;
  color: string;
  created_at: string;
  updated_at: string;
}

function extractTime(iso: string): string | null {
  const match = /T(\d{2}:\d{2})/.exec(iso);
  return match?.[1] ?? null;
}

function mapEvent(row: EventRow): CalendarEvent {
  const allDay = row.all_day === 1;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    date: row.start_at.slice(0, 10),
    startTime: allDay ? null : extractTime(row.start_at),
    endTime: allDay ? null : extractTime(row.end_at),
    allDay,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildEventTimestamps(draft: CalendarEventDraft): { startAt: string; endAt: string } {
  if (draft.allDay) {
    return { startAt: `${draft.date}T00:00:00`, endAt: `${draft.date}T23:59:59` };
  }
  const startTime = draft.startTime && /^\d{2}:\d{2}$/.test(draft.startTime) ? draft.startTime : '09:00';
  const endTime = draft.endTime && /^\d{2}:\d{2}$/.test(draft.endTime) ? draft.endTime : startTime;
  return { startAt: `${draft.date}T${startTime}:00`, endAt: `${draft.date}T${endTime}:00` };
}

export const eventRepository = {
  async getById(db: SQLiteDatabase, id: string): Promise<CalendarEvent | null> {
    const row = await db.getFirstAsync<EventRow>(
      `SELECT id, title, description, start_at, end_at, all_day, color, created_at, updated_at
       FROM events
       WHERE id = ? AND deleted_at IS NULL`,
      id,
    );
    return row ? mapEvent(row) : null;
  },

  async listRange(db: SQLiteDatabase, startDate: string, endDate: string): Promise<CalendarEvent[]> {
    const rows = await db.getAllAsync<EventRow>(
      `SELECT id, title, description, start_at, end_at, all_day, color, created_at, updated_at
       FROM events
       WHERE deleted_at IS NULL AND substr(start_at, 1, 10) BETWEEN ? AND ?
       ORDER BY start_at ASC`,
      startDate,
      endDate,
    );
    return rows.map(mapEvent);
  },

  async create(db: SQLiteDatabase, draft: CalendarEventDraft): Promise<string> {
    const clean = draft.title.trim();
    if (!clean) throw new Error('Event title cannot be empty');
    const id = Crypto.randomUUID();
    const timestamp = now();
    const { startAt, endAt } = buildEventTimestamps(draft);
    await db.runAsync(
      `INSERT INTO events (id, area_id, title, description, start_at, end_at, all_day, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      GENERAL_AREA_ID,
      clean,
      draft.description?.trim() ? draft.description.trim() : null,
      startAt,
      endAt,
      draft.allDay ? 1 : 0,
      draft.color || '#8B5CF6',
      timestamp,
      timestamp,
    );
    return id;
  },

  async update(db: SQLiteDatabase, id: string, draft: CalendarEventDraft): Promise<void> {
    const clean = draft.title.trim();
    if (!clean) throw new Error('Event title cannot be empty');
    const { startAt, endAt } = buildEventTimestamps(draft);
    await db.runAsync(
      `UPDATE events
       SET title = ?, description = ?, start_at = ?, end_at = ?, all_day = ?, color = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
      clean,
      draft.description?.trim() ? draft.description.trim() : null,
      startAt,
      endAt,
      draft.allDay ? 1 : 0,
      draft.color || '#8B5CF6',
      now(),
      id,
    );
  },

  async remove(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('DELETE FROM events WHERE id = ?', id);
  },
};

// ─── Global Search ───────────────────────────────────────────────────────────

interface SearchTaskRow {
  id: string;
  title: string;
  notes: string | null;
  due_date: string | null;
  priority: number;
  status: TaskItem['status'];
  completed_on: string | null;
  project_id: string | null;
  column_id: string | null;
  milestone_id: string | null;
  estimated_minutes: number | null;
  focused_minutes: number;
  created_at: string;
  updated_at: string;
  project_name: string | null;
}

export const searchRepository = {
  async search(db: SQLiteDatabase, filter: SearchFilter): Promise<SearchResults> {
    const trimmed = filter.query.trim();
    const pattern = `%${trimmed}%`;
    const hasText = trimmed.length > 0;
    const hasTaskFilter =
      (filter.status && filter.status !== 'ALL') ||
      (filter.priority !== undefined && filter.priority !== null) ||
      Boolean(filter.projectId) ||
      Boolean(filter.tagId) ||
      (filter.dueFilter && filter.dueFilter !== 'ALL');

    if (!hasText && !hasTaskFilter) {
      return { tasks: [], projects: [], inbox: [] };
    }

    const conditions: string[] = ['t.deleted_at IS NULL'];
    const params: (string | number)[] = [];

    if (hasText) {
      conditions.push(
        `(t.title LIKE ? COLLATE NOCASE OR COALESCE(t.notes, '') LIKE ? COLLATE NOCASE OR EXISTS (SELECT 1 FROM task_subtasks s WHERE s.task_id = t.id AND s.title LIKE ? COLLATE NOCASE))`,
      );
      params.push(pattern, pattern, pattern);
    }

    if (filter.status && filter.status !== 'ALL') {
      conditions.push('t.status = ?');
      params.push(filter.status);
    }

    if (filter.priority !== undefined && filter.priority !== null) {
      conditions.push('t.priority = ?');
      params.push(filter.priority);
    }

    if (filter.projectId) {
      conditions.push('t.project_id = ?');
      params.push(filter.projectId);
    }

    if (filter.tagId) {
      conditions.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = ?)');
      params.push(filter.tagId);
    }

    if (filter.dueFilter === 'WITH_DATE') {
      conditions.push('t.due_date IS NOT NULL');
    } else if (filter.dueFilter === 'NO_DATE') {
      conditions.push('t.due_date IS NULL');
    }

    const taskRows = await db.getAllAsync<SearchTaskRow>(
      `SELECT t.id, t.title, t.notes, t.due_date, t.priority, t.status, t.completed_on,
              t.project_id, t.column_id, t.milestone_id, t.estimated_minutes, t.focused_minutes,
              t.created_at, t.updated_at, p.name AS project_name
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY CASE WHEN t.status = 'OPEN' THEN 0 WHEN t.status = 'DONE' THEN 1 ELSE 2 END,
                t.priority DESC, t.updated_at DESC
       LIMIT 80`,
      ...params,
    );

    const tasks: SearchTaskHit[] = taskRows.map((row) => ({
      id: row.id,
      title: row.title,
      notes: row.notes,
      dueDate: row.due_date,
      priority: Math.min(3, Math.max(0, row.priority)) as TaskItem['priority'],
      status: row.status,
      completedOn: row.completed_on,
      projectId: row.project_id,
      columnId: row.column_id,
      milestoneId: row.milestone_id,
      estimatedMinutes: row.estimated_minutes ?? null,
      focusedMinutes: row.focused_minutes ?? 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      projectName: row.project_name,
    }));

    // Only search projects and inbox when a text query is active and no task-only filter narrows it out.
    let projects: ProjectSummary[] = [];
    let inbox: InboxItem[] = [];

    if (hasText && !filter.tagId && filter.priority == null && (!filter.status || filter.status === 'ALL')) {
      projects = await db.getAllAsync<ProjectSummary>(
        `SELECT p.id, p.name, p.description, p.color, p.icon, p.pinned, p.archived_at AS archivedAt,
                p.created_at AS createdAt,
                (SELECT COUNT(*) FROM tasks t
                 WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'OPEN') AS openTasks,
                (SELECT COUNT(*) FROM tasks t
                 WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status != 'ARCHIVED') AS totalTasks,
                (SELECT COUNT(*) FROM project_columns c
                 WHERE c.project_id = p.id AND c.deleted_at IS NULL) AS columnCount
         FROM projects p
         WHERE p.deleted_at IS NULL
           AND (p.name LIKE ? COLLATE NOCASE OR COALESCE(p.description, '') LIKE ? COLLATE NOCASE)
         ORDER BY p.archived_at IS NOT NULL ASC, p.pinned DESC, p.updated_at DESC
         LIMIT 20`,
        pattern,
        pattern,
      );

      const inboxRows = await db.getAllAsync<{ id: string; content: string; created_at: string }>(
        `SELECT id, content, created_at
         FROM inbox_items
         WHERE deleted_at IS NULL AND content LIKE ? COLLATE NOCASE
         ORDER BY created_at DESC
         LIMIT 20`,
        pattern,
      );
      inbox = inboxRows.map((row) => ({ id: row.id, content: row.content, createdAt: row.created_at }));
    }

    return { tasks, projects, inbox };
  },
};

// ─── Weekly Stats & Progress ─────────────────────────────────────────────────

export const statsRepository = {
  async getWeeklyStats(db: SQLiteDatabase, today: string): Promise<WeeklyStats> {
    const start7 = shiftDateKey(today, -6);
    const start30 = shiftDateKey(today, -29);
    const streakStart = shiftDateKey(today, -90);

    const [
      taskDailyRows,
      occDailyRows,
      summaryRow,
      streakRows,
      projectRows,
    ] = await Promise.all([
      db.getAllAsync<{ day: string; count: number }>(
        `SELECT completed_on AS day, COUNT(*) AS count
         FROM tasks
         WHERE deleted_at IS NULL AND status = 'DONE' AND completed_on BETWEEN ? AND ?
         GROUP BY completed_on`,
        start7,
        today,
      ),
      db.getAllAsync<{ day: string; count: number }>(
        `SELECT completed_on AS day, COUNT(*) AS count
         FROM task_occurrences
         WHERE completed_on BETWEEN ? AND ?
         GROUP BY completed_on`,
        start7,
        today,
      ),
      db.getFirstAsync<{
        completed30Tasks: number;
        completed30Occ: number;
        focusedMinutesTotal: number;
        openTasksCount: number;
        overdueTasksCount: number;
      }>(
        `SELECT
          (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 'DONE' AND completed_on BETWEEN ? AND ?) AS completed30Tasks,
          (SELECT COUNT(*) FROM task_occurrences WHERE completed_on BETWEEN ? AND ?) AS completed30Occ,
          (SELECT COALESCE(SUM(focused_minutes), 0) FROM tasks WHERE deleted_at IS NULL) AS focusedMinutesTotal,
          (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 'OPEN') AS openTasksCount,
          (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 'OPEN' AND due_date < ?) AS overdueTasksCount`,
        start30,
        today,
        start30,
        today,
        today,
      ),
      db.getAllAsync<{ day: string }>(
        `SELECT DISTINCT day FROM (
          SELECT completed_on AS day FROM tasks WHERE deleted_at IS NULL AND status = 'DONE' AND completed_on BETWEEN ? AND ?
          UNION
          SELECT completed_on AS day FROM task_occurrences WHERE completed_on BETWEEN ? AND ?
        ) ORDER BY day DESC`,
        streakStart,
        today,
        streakStart,
        today,
      ),
      db.getAllAsync<ProjectProgressStat>(
        `SELECT p.id, p.name, p.color, p.icon,
                (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'DONE') AS completedTasks,
                (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status != 'ARCHIVED') AS totalTasks
         FROM projects p
         WHERE p.deleted_at IS NULL AND p.archived_at IS NULL
         ORDER BY p.pinned DESC, p.position ASC, p.created_at ASC`,
      ),
    ]);

    const taskByDay = new Map(taskDailyRows.map((r) => [r.day, Number(r.count)]));
    const occByDay = new Map(occDailyRows.map((r) => [r.day, Number(r.count)]));

    const days: DailyCompletionPoint[] = [];
    let completedLast7Days = 0;
    for (let i = 6; i >= 0; i -= 1) {
      const date = shiftDateKey(today, -i);
      const completedTasks = taskByDay.get(date) ?? 0;
      const completedOccurrences = occByDay.get(date) ?? 0;
      const total = completedTasks + completedOccurrences;
      completedLast7Days += total;
      days.push({ date, completedTasks, completedOccurrences, total });
    }

    // Current streak: consecutive days with >= 1 completion ending today or yesterday
    const activeDays = new Set(streakRows.map((r) => r.day));
    let currentStreakDays = 0;
    let cursor = activeDays.has(today) ? today : shiftDateKey(today, -1);
    while (activeDays.has(cursor)) {
      currentStreakDays += 1;
      cursor = shiftDateKey(cursor, -1);
    }

    return {
      days,
      completedLast7Days,
      completedLast30Days: Number(summaryRow?.completed30Tasks ?? 0) + Number(summaryRow?.completed30Occ ?? 0),
      focusedMinutesTotal: Number(summaryRow?.focusedMinutesTotal ?? 0),
      openTasksCount: Number(summaryRow?.openTasksCount ?? 0),
      overdueTasksCount: Number(summaryRow?.overdueTasksCount ?? 0),
      currentStreakDays,
      projects: projectRows.map((p) => ({
        ...p,
        completedTasks: Number(p.completedTasks ?? 0),
        totalTasks: Number(p.totalTasks ?? 0),
      })),
    };
  },
};
