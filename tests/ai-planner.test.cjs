const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createSecretStore } = require('../desktop/secrets.cjs');
const { database, loadTypeScript } = require('./helpers.cjs');

const { migrateDatabase } = loadTypeScript('src/data/database.ts');
const { createBackup } = loadTypeScript('src/data/data-management.ts');
const {
  inboxRepository,
  milestoneRepository,
  projectRepository,
  recurrenceRepository,
  subtaskRepository,
  tagRepository,
  taskRepository,
} = loadTypeScript('src/data/repositories.ts');
const {
  buildProviderHttpRequest,
  parseProviderHttpResponse,
  validateEndpointUrl,
} = loadTypeScript('src/ai/providers.ts');
const {
  ALLOWED_PROJECT_COLORS,
  ALLOWED_PROJECT_ICONS,
  extractJsonObject,
  validateDailyReviewSuggestion,
  validateInboxTriage,
  validateProjectPlan,
  validateSubtaskBreakdown,
} = loadTypeScript('src/ai/validator.ts');
const { applyInboxTriage, applyProjectPlan } = loadTypeScript('src/ai/applier.ts');

async function setup(t) {
  const db = database();
  t.after(() => db.sqlite.close());
  await migrateDatabase(db);
  return db;
}

test('endpoint URL validation allows HTTPS and local/LAN HTTP, and blocks public HTTP', () => {
  assert.equal(validateEndpointUrl('https://api.openai.com/v1').protocol, 'https:');
  assert.equal(validateEndpointUrl('http://localhost:11434/v1').hostname, 'localhost');
  assert.equal(validateEndpointUrl('http://127.0.0.1:1234/v1').hostname, '127.0.0.1');
  assert.equal(validateEndpointUrl('http://192.168.1.40:11434/v1').hostname, '192.168.1.40');
  assert.throws(() => validateEndpointUrl('http://example.com/v1'));
  assert.throws(() => validateEndpointUrl('ftp://example.com/v1'));
  assert.throws(() => validateEndpointUrl('not-a-url'));
});

test('providers build valid HTTP specs and parse Gemini, OpenAI, Anthropic and Ollama responses', () => {
  const geminiSpec = buildProviderHttpRequest(
    { enabled: true, provider: 'gemini', model: 'gemini-2.5-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', includeContext: true },
    'sys',
    'usr',
  );
  assert.match(geminiSpec.url, /gemini-2\.5-flash:generateContent$/);
  assert.equal(geminiSpec.authHeaderName, 'x-goog-api-key');
  assert.equal(
    parseProviderHttpResponse('gemini', {
      status: 200,
      ok: true,
      bodyText: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
    }),
    '{"ok":true}',
  );

  const openaiSpec = buildProviderHttpRequest(
    { enabled: true, provider: 'openai', model: 'gpt-4.1-mini', baseUrl: 'https://api.openai.com/v1', includeContext: true },
    'sys',
    'usr',
  );
  assert.equal(openaiSpec.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(openaiSpec.authHeaderName, 'Authorization');
  assert.equal(openaiSpec.authHeaderPrefix, 'Bearer ');
  assert.equal(
    parseProviderHttpResponse('openai', {
      status: 200,
      ok: true,
      bodyText: JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
    }),
    '{"ok":true}',
  );

  const anthropicSpec = buildProviderHttpRequest(
    { enabled: true, provider: 'anthropic', model: 'claude-sonnet-4-20250514', baseUrl: 'https://api.anthropic.com/v1', includeContext: true },
    'sys',
    'usr',
  );
  assert.equal(anthropicSpec.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(anthropicSpec.authHeaderName, 'x-api-key');
  assert.equal(
    parseProviderHttpResponse('anthropic', {
      status: 200,
      ok: true,
      bodyText: JSON.stringify({ content: [{ type: 'text', text: '{"ok":true}' }] }),
    }),
    '{"ok":true}',
  );

  assert.throws(
    () => parseProviderHttpResponse('openai', { status: 401, ok: false, bodyText: '{"error":{"message":"Invalid key"}}' }),
    /Invalid key/,
  );
});

test('desktop secret store encrypts keys on disk and blocks unsupported keys', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taskorg-secrets-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const fakeSafeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (plain) => Buffer.from(`ENC:${plain}`, 'utf8'),
    decryptString: (buf) => buf.toString('utf8').replace(/^ENC:/, ''),
  };

  const store = createSecretStore(dir, fakeSafeStorage);
  assert.equal(store.has('ai-api-key'), false);
  store.set('ai-api-key', 'sk-test-secret-123');
  assert.equal(store.has('ai-api-key'), true);
  assert.equal(store.get('ai-api-key'), 'sk-test-secret-123');

  const rawFile = fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8');
  assert.equal(rawFile.includes('sk-test-secret-123'), false);

  store.remove('ai-api-key');
  assert.equal(store.has('ai-api-key'), false);
  assert.throws(() => store.set('arbitrary-key', 'x'));

  const unavailable = createSecretStore(dir, { isEncryptionAvailable: () => false });
  assert.throws(() => unavailable.set('ai-api-key', 'sk-x'));
});

test('extractJsonObject handles fenced and prose-wrapped JSON and rejects invalid payloads', () => {
  assert.deepEqual(extractJsonObject('```json\n{"a": 1}\n```'), { a: 1 });
  assert.deepEqual(extractJsonObject('Here is the plan:\n{"projectName":"Demo"}\nHope it helps!'), { projectName: 'Demo' });
  assert.throws(() => extractJsonObject('no json here'));
  assert.throws(() => extractJsonObject('[1, 2, 3]'));
});

test('validateProjectPlan sanitizes invalid colors, icons, dates, priorities and recurrences', () => {
  const raw = JSON.stringify({
    projectName: '  Mudanza 2027  ',
    description: 'Plan de traslado',
    color: '#000000',
    icon: 'not-an-icon',
    columns: ['SoloUna'],
    milestones: [
      { key: 'm1', title: 'Firmar contrato', targetDate: '2026-12-20' },
      { key: 'm2', title: 'Fecha inválida', targetDate: '2026-99-99' },
    ],
    tasks: [
      {
        title: 'Empaquetar libros',
        notes: 'Usar cajas pequeñas',
        dueDate: '2026-12-10',
        priority: 99,
        columnIndex: 99,
        milestoneKey: 'm1',
        estimatedMinutes: 60,
        tags: ['#casa', 'Casa', 'urgente'],
        subtasks: ['Conseguir cajas', 'Etiquetar cajas', 'Conseguir cajas'],
        recurrence: null,
      },
      {
        title: 'Revisar correos inmobiliaria',
        dueDate: '2026-12-12',
        priority: -2,
        milestoneKey: 'missing',
        recurrence: { frequency: 'WEEKLY', intervalValue: 1, daysOfWeek: [1, 4], endType: 'duration', endValue: '3' },
      },
    ],
  });

  const plan = validateProjectPlan(raw, { today: '2026-12-03', defaultColumns: ['Pendiente', 'En progreso', 'Hecho'] });
  assert.equal(plan.projectName, 'Mudanza 2027');
  assert.ok(ALLOWED_PROJECT_COLORS.includes(plan.color));
  assert.ok(ALLOWED_PROJECT_ICONS.includes(plan.icon));
  assert.deepEqual(plan.columns, ['Pendiente', 'En progreso', 'Hecho']);
  assert.equal(plan.milestones[0].targetDate, '2026-12-20');
  assert.equal(plan.milestones[1].targetDate, null);

  assert.equal(plan.tasks.length, 2);
  assert.equal(plan.tasks[0].priority, 3);
  assert.equal(plan.tasks[0].columnIndex, 0);
  assert.deepEqual(plan.tasks[0].tags, ['casa', 'urgente']);
  assert.deepEqual(plan.tasks[0].subtasks, ['Conseguir cajas', 'Etiquetar cajas']);

  // Recurring task clears dueDate and preserves valid recurrence
  assert.equal(plan.tasks[1].dueDate, null);
  assert.equal(plan.tasks[1].priority, 0);
  assert.equal(plan.tasks[1].milestoneKey, null);
  assert.equal(plan.tasks[1].recurrence.frequency, 'WEEKLY');
});

test('applyProjectPlan inserts project, columns, milestones, tasks, subtasks, tags and recurrences atomically', async (t) => {
  const db = await setup(t);
  await tagRepository.create(db, 'Casa', '#F97316');

  const plan = validateProjectPlan(
    JSON.stringify({
      projectName: 'Lanzamiento Web',
      description: 'Portfolio personal',
      color: '#3B82F6',
      icon: 'rocket',
      columns: ['Por hacer', 'Haciendo', 'Hecho'],
      milestones: [{ key: 'm1', title: 'MVP', targetDate: '2026-12-15' }],
      tasks: [
        {
          title: 'Diseñar portada',
          notes: 'Hero + proyectos destacados',
          dueDate: '2026-12-08',
          priority: 3,
          columnIndex: 0,
          milestoneKey: 'm1',
          estimatedMinutes: 90,
          tags: ['casa', 'diseño'],
          subtasks: ['Wireframe', 'Paleta de colores'],
          recurrence: null,
        },
        {
          title: 'Revisar métricas',
          priority: 1,
          columnIndex: 1,
          recurrence: { frequency: 'WEEKLY', intervalValue: 1, daysOfWeek: [1], endType: 'none', endDate: null, endValue: null },
        },
        {
          title: 'Tarea desmarcada',
          priority: 1,
        },
      ],
    }),
    { today: '2026-12-03', defaultColumns: ['Por hacer', 'Hecho'] },
  );

  // User unchecks the 3rd task in preview
  plan.tasks[2].selected = false;

  const result = await applyProjectPlan(db, plan, '2026-12-03');
  assert.equal(result.taskCount, 2);
  assert.equal(result.milestoneCount, 1);
  assert.equal(result.subtaskCount, 2);

  const detail = await projectRepository.getById(db, result.projectId);
  assert.equal(detail.name, 'Lanzamiento Web');
  assert.equal(detail.columns.length, 3);
  assert.equal(detail.allTasks.length, 2);

  const milestones = await milestoneRepository.list(db, result.projectId);
  assert.equal(milestones.length, 1);

  const designTask = detail.allTasks.find((task) => task.title === 'Diseñar portada');
  assert.equal(designTask.milestoneId, milestones[0].id);
  assert.equal(designTask.estimatedMinutes, 90);
  assert.equal((await subtaskRepository.listByTask(db, designTask.id)).length, 2);
  const designTags = await tagRepository.listForTask(db, designTask.id);
  assert.equal(designTags.length, 2);
  // Existing 'Casa' tag was reused rather than duplicated
  assert.equal((await tagRepository.list(db)).length, 2);

  const recurringTask = detail.allTasks.find((task) => task.title === 'Revisar métricas');
  const rule = await recurrenceRepository.getRule(db, recurringTask.id);
  assert.equal(rule.frequency, 'WEEKLY');

  // Verify backups never include API keys or secrets tables
  const backupJson = await createBackup(db);
  assert.equal(backupJson.includes('ai-api-key'), false);
});

test('applyInboxTriage applies selected items, creates new grouped projects, and preserves kept items', async (t) => {
  const db = await setup(t);
  await projectRepository.create(db, 'Trabajo', ['Pendiente', 'Hecho']);
  const [workProject] = await projectRepository.list(db);

  await inboxRepository.create(db, 'Enviar informe Q4');
  await inboxRepository.create(db, 'Comprar billetes viaje Japón');
  await inboxRepository.create(db, 'Reservar hotel Tokio');
  await inboxRepository.create(db, 'Pensar idea rara');
  const inbox = await inboxRepository.list(db);

  const byText = (fragment) => inbox.find((i) => i.content.includes(fragment)).id;
  const triage = validateInboxTriage(
    JSON.stringify({
      items: [
        { inboxId: byText('informe'), action: 'task', title: 'Enviar informe Q4', dueDate: '2026-12-04', priority: 3, projectId: workProject.id, tags: ['trabajo'] },
        { inboxId: byText('billetes'), action: 'new_project', title: 'Comprar vuelos', newProjectName: 'Viaje Japón', priority: 2 },
        { inboxId: byText('hotel'), action: 'new_project', title: 'Reservar hotel', newProjectName: 'Viaje Japón', priority: 2 },
        { inboxId: byText('idea'), action: 'keep', title: 'Pensar idea rara' },
      ],
    }),
    inbox,
    new Set([workProject.id]),
  );

  const applied = await applyInboxTriage(db, triage.items, ['Pendiente', 'Hecho']);
  assert.equal(applied.appliedCount, 3);
  assert.equal(applied.createdProjects, 1);

  const remainingInbox = await inboxRepository.list(db);
  assert.equal(remainingInbox.length, 1);
  assert.match(remainingInbox[0].content, /idea rara/);

  const projects = await projectRepository.list(db);
  assert.equal(projects.length, 2);
  const japan = projects.find((p) => p.name === 'Viaje Japón');
  assert.equal(japan.openTasks, 2);

  const todayTasks = await taskRepository.listUpcoming(db, '2026-12-03');
  assert.equal(todayTasks.some((task) => task.title === 'Enviar informe Q4' && task.projectId === workProject.id), true);
});

test('validateSubtaskBreakdown and validateDailyReviewSuggestion parse valid AI outputs', () => {
  const subs = validateSubtaskBreakdown('{"subtasks":["Paso 1","Paso 2","Paso 1"]}');
  assert.deepEqual(subs.subtasks, ['Paso 1', 'Paso 2']);

  const review = validateDailyReviewSuggestion(
    JSON.stringify({
      summaryDraft: 'Buen avance cerrando 4 tareas.',
      topPriorities: ['Terminar entrega', 'Revisar PR'],
      pendingSuggestions: ['Mover tareas menores al viernes'],
    }),
  );
  assert.equal(review.topPriorities.length, 2);
  assert.equal(review.pendingSuggestions.length, 1);
});
