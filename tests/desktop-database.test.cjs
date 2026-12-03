const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { database: mobileDatabase, loadTypeScript } = require('./helpers.cjs');
const { createDatabaseHost } = require('../desktop/database.cjs');
const { createDesktopDatabase } = loadTypeScript('src/platform/desktop/sqlite-adapter.ts');
const { migrateDatabase, DATABASE_NAME, DATABASE_VERSION } = loadTypeScript('src/data/database.ts');
const { createBackup, restoreBackup } = loadTypeScript('src/data/data-management.ts');
const { inboxRepository, projectRepository, taskRepository, recurrenceRepository, subtaskRepository, tagRepository } = loadTypeScript('src/data/repositories.ts');

// Mirrors desktop/main.cjs + preload.cjs: every call crosses an async boundary and
// its result is structured-cloned, exactly like Electron IPC.
function ipcBridge(host) {
  const call = (method) => async (...args) => structuredClone(host[method](...structuredClone(args)));
  return Object.fromEntries(['open', 'exec', 'run', 'get', 'all', 'begin', 'commit', 'rollback'].map((name) => [name, call(name)]));
}

const openHosts = new Set();

function profileDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'taskorg-desktop-test-'));
  t.after(() => {
    // Windows cannot delete a database file that is still open.
    for (const host of openHosts) host.close();
    openHosts.clear();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}

async function openDesktop(t, directory) {
  const host = createDatabaseHost(directory);
  openHosts.add(host);
  const bridge = ipcBridge(host);
  await bridge.open(DATABASE_NAME);
  const db = createDesktopDatabase(bridge);
  await migrateDatabase(db);
  return { host, db };
}

async function seed(db) {
  await taskRepository.createForToday(db, 'Tarea del ordenador 💻', '2026-11-24');
  await inboxRepository.create(db, 'Anotación con ñ y "comillas"');
  await projectRepository.create(db, 'Proyecto compartido', ['Ideas', 'Hecho'], { color: '#2DBE8C', icon: 'rocket' });
  const [task] = await taskRepository.listToday(db, '2026-11-24');
  await taskRepository.addFocusedMinutes(db, task.id, 25);
  await subtaskRepository.create(db, task.id, 'Comprobar backup v5');
  const tag = await tagRepository.create(db, 'desktop', '#6366F1');
  await tagRepository.setTaskTags(db, task.id, [tag.id]);
  await recurrenceRepository.saveRule(db, task.id, {
    frequency: 'WEEKLY', intervalValue: 1, daysOfWeek: [1, 5], endDate: null, endType: 'duration', endValue: '4',
  }, '2026-11-24');
}

test('the desktop database lives in a file, migrates once and survives a restart', async (t) => {
  const directory = profileDirectory(t);
  const first = await openDesktop(t, directory);
  await seed(first.db);
  first.host.close();

  assert.ok(fs.existsSync(path.join(directory, DATABASE_NAME)));
  const second = await openDesktop(t, directory);
  assert.equal((await second.db.getFirstAsync('PRAGMA user_version')).user_version, DATABASE_VERSION);
  assert.deepEqual((await second.db.getAllAsync('SELECT title FROM tasks')).map((row) => row.title), ['Tarea del ordenador 💻']);
  assert.equal((await recurrenceRepository.getRule(second.db, (await second.db.getFirstAsync('SELECT id FROM tasks')).id)).endValue, '4');
});

test('a phone backup imports on the computer and a computer backup imports on the phone', async (t) => {
  const phone = mobileDatabase();
  t.after(() => phone.sqlite.close());
  await migrateDatabase(phone);
  await seed(phone);
  await taskRepository.createForToday(phone, 'Solo en el móvil', '2026-11-25');
  const phoneBackup = await createBackup(phone, { language: 'es', theme: 'dark' });

  const { db: computer } = await openDesktop(t, profileDirectory(t));
  await inboxRepository.create(computer, 'Se sustituirá al importar');
  assert.deepEqual(await restoreBackup(computer, phoneBackup), { language: 'es', theme: 'dark' });
  assert.deepEqual(JSON.parse(await createBackup(computer)).tables, JSON.parse(phoneBackup).tables);

  await taskRepository.createForToday(computer, 'Creada en el ordenador', '2026-11-26');
  const computerBackup = await createBackup(computer, { language: 'en', theme: 'light' });
  const otherPhone = mobileDatabase();
  t.after(() => otherPhone.sqlite.close());
  await migrateDatabase(otherPhone);
  assert.deepEqual(await restoreBackup(otherPhone, computerBackup), { language: 'en', theme: 'light' });
  assert.deepEqual(JSON.parse(await createBackup(otherPhone)).tables, JSON.parse(computerBackup).tables);
});

test('statements from other screens wait for a running transaction instead of joining it', async (t) => {
  const { db } = await openDesktop(t, profileDirectory(t));
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const order = [];

  const failing = db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync("INSERT INTO inbox_items (id, content, created_at, updated_at) VALUES ('rolled-back', 'x', 'now', 'now')");
    order.push('transaction wrote');
    await gate;
    throw new Error('cancelled');
  });
  const outside = db.runAsync("INSERT INTO inbox_items (id, content, created_at, updated_at) VALUES ('kept', 'y', 'now', 'now')")
    .then(() => order.push('outside wrote'));

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(order, ['transaction wrote']);
  release();
  await assert.rejects(failing, /cancelled/);
  await outside;
  assert.deepEqual((await db.getAllAsync('SELECT id FROM inbox_items')).map((row) => row.id), ['kept']);

  // The connection is usable again after a rollback.
  await inboxRepository.moveToToday(db, { id: 'kept', content: 'y', createdAt: 'now' }, '2026-11-24');
  assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM tasks')).n, 1);
});

test('the desktop host binds parameters the way expo-sqlite does', async (t) => {
  const { db } = await openDesktop(t, profileDirectory(t));
  await db.runAsync('CREATE TABLE sample (a, b, c)');
  await db.runAsync('INSERT INTO sample VALUES (?, ?, ?)', 1, 'dos', null);
  await db.runAsync('INSERT INTO sample VALUES (?, ?, ?)', [2, true, undefined]);
  const result = await db.runAsync('INSERT INTO sample VALUES ($a, $b, $c)', { $a: 3, $b: false, $c: 'tres' });
  assert.deepEqual(result, { changes: 1, lastInsertRowId: 3 });
  assert.deepEqual(await db.getAllAsync('SELECT a, b, c FROM sample ORDER BY a'), [
    { a: 1, b: 'dos', c: null },
    { a: 2, b: 1, c: null },
    { a: 3, b: 0, c: 'tres' },
  ]);
  assert.equal(await db.getFirstAsync('SELECT * FROM sample WHERE a = ?', 99), null);
});

test('the desktop host only opens TaskOrg database files inside its profile folder', (t) => {
  const host = createDatabaseHost(profileDirectory(t));
  for (const name of ['../outside.db', 'C:\\evil.db', 'taskorg.sqlite', '']) {
    assert.throws(() => host.open(name), /Invalid database name/);
  }
});
