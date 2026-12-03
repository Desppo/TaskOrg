const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// The renderer only knows this name; it can never point the host at another file.
const DATABASE_FILE = /^[A-Za-z0-9_-]+\.db$/;

function bindable(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

// Returns the argument list for StatementSync#run/get/all: positional values are
// spread, named parameters travel as a single object.
function normalizeParams(params) {
  if (Array.isArray(params)) return params.map(bindable);
  if (params && typeof params === 'object' && !ArrayBuffer.isView(params)) {
    return [Object.fromEntries(Object.entries(params).map(([key, value]) => [key, bindable(value)]))];
  }
  return [];
}

/**
 * SQLite host used by the Electron main process. It mirrors the subset of
 * expo-sqlite that TaskOrg uses so the shared repositories run unchanged.
 */
function createDatabaseHost(directory) {
  let connection = null;
  let openName = null;

  function database() {
    if (!connection) throw new Error('Database is not open');
    return connection;
  }

  return {
    open(name) {
      if (typeof name !== 'string' || !DATABASE_FILE.test(name)) throw new Error('Invalid database name');
      if (connection && openName === name) {
        // A reloaded window may have left a transaction open; never let it leak into new work.
        if (connection.isTransaction) connection.exec('ROLLBACK');
        return;
      }
      if (connection) connection.close();
      fs.mkdirSync(directory, { recursive: true });
      connection = new DatabaseSync(path.join(directory, name));
      openName = name;
    },
    exec(sql) {
      database().exec(String(sql));
    },
    run(sql, params) {
      const result = database().prepare(String(sql)).run(...normalizeParams(params));
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    get(sql, params) {
      return database().prepare(String(sql)).get(...normalizeParams(params)) ?? null;
    },
    all(sql, params) {
      return database().prepare(String(sql)).all(...normalizeParams(params));
    },
    begin() {
      database().exec('BEGIN IMMEDIATE');
    },
    commit() {
      database().exec('COMMIT');
    },
    rollback() {
      const db = database();
      if (db.isTransaction) db.exec('ROLLBACK');
    },
    close() {
      if (!connection) return;
      if (connection.isTransaction) connection.exec('ROLLBACK');
      connection.close();
      connection = null;
      openName = null;
    },
  };
}

module.exports = { createDatabaseHost };
