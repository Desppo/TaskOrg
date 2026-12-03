const { contextBridge, ipcRenderer } = require('electron');

// The only surface the renderer sees. Everything goes through validated IPC
// handlers in main.cjs; the page itself has no Node.js access.
contextBridge.exposeInMainWorld('taskorgDesktop', {
  platform: process.platform,
  db: {
    open: (name) => ipcRenderer.invoke('db:open', name),
    exec: (sql) => ipcRenderer.invoke('db:exec', sql),
    run: (sql, params) => ipcRenderer.invoke('db:run', sql, params),
    get: (sql, params) => ipcRenderer.invoke('db:get', sql, params),
    all: (sql, params) => ipcRenderer.invoke('db:all', sql, params),
    begin: () => ipcRenderer.invoke('db:begin'),
    commit: () => ipcRenderer.invoke('db:commit'),
    rollback: () => ipcRenderer.invoke('db:rollback'),
  },
  dialogs: {
    message: (options) => ipcRenderer.invoke('dialog:message', options),
    saveText: (options) => ipcRenderer.invoke('file:save-text', options),
    openText: (options) => ipcRenderer.invoke('file:open-text', options),
  },
  secrets: {
    set: (key, value) => ipcRenderer.invoke('secrets:set', key, value),
    has: (key) => ipcRenderer.invoke('secrets:has', key),
    remove: (key) => ipcRenderer.invoke('secrets:delete', key),
  },
  ai: {
    request: (options) => ipcRenderer.invoke('ai:request', options),
  },
});
