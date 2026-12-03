const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, protocol, safeStorage, shell } = require('electron');
const { createDatabaseHost } = require('./database.cjs');
const { createSecretStore } = require('./secrets.cjs');

const SCHEME = 'app';
const APP_HOST = 'taskorg';
const APP_ORIGIN = `${SCHEME}://${APP_HOST}`;
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_AI_RESPONSE_BYTES = 2 * 1024 * 1024;
const ALLOWED_AI_HEADERS = new Set(['content-type', 'anthropic-version', 'http-referer', 'x-title']);
const ALLOWED_AUTH_HEADERS = new Set(['authorization', 'x-api-key', 'x-goog-api-key']);

// Lets developers run against a throwaway profile instead of their real data.
if (process.env.TASKORG_USER_DATA_DIR) app.setPath('userData', path.resolve(process.env.TASKORG_USER_DATA_DIR));

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const rendererRoot = app.isPackaged
  ? path.join(process.resourcesPath, 'renderer')
  : path.join(__dirname, '..', 'dist', 'web');

let mainWindow = null;
let databaseHost = null;
let secretStore = null;

if (!app.requestSingleInstanceLock()) {
  // A second process would open the same database file with its own stale view.
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(start);
}

function start() {
  databaseHost = createDatabaseHost(app.getPath('userData'));
  secretStore = createSecretStore(app.getPath('userData'), safeStorage);
  protocol.handle(SCHEME, serveRenderer);
  registerIpc();
  Menu.setApplicationMenu(buildMenu());
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  try { databaseHost?.close(); } catch (error) { console.error('[TaskOrg] Could not close database', error); }
});

function serveRenderer(request) {
  const { pathname } = new URL(request.url);
  const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(rendererRoot, relative);
  const inside = path.relative(rendererRoot, file);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return new Response('Forbidden', { status: 403 });
  if (relative && fs.existsSync(file) && fs.statSync(file).isFile()) return net.fetch(pathToFileURL(file).toString());
  // Missing files with an extension are real 404s; anything else is a router path.
  if (path.extname(relative)) return new Response('Not found', { status: 404 });
  return net.fetch(pathToFileURL(path.join(rendererRoot, 'index.html')).toString());
}

function isTrustedUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    // WHATWG gives custom schemes an opaque "null" origin, so compare scheme and host.
    return parsed.protocol === `${SCHEME}:` && parsed.host === APP_HOST;
  } catch {
    return false;
  }
}

function handle(channel, listener) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrustedUrl(event.senderFrame?.url)) throw new Error('Untrusted sender');
    return listener(event, ...args);
  });
}

function registerIpc() {
  handle('db:open', (_event, name) => databaseHost.open(name));
  handle('db:exec', (_event, sql) => databaseHost.exec(sql));
  handle('db:run', (_event, sql, params) => databaseHost.run(sql, params));
  handle('db:get', (_event, sql, params) => databaseHost.get(sql, params));
  handle('db:all', (_event, sql, params) => databaseHost.all(sql, params));
  handle('db:begin', () => databaseHost.begin());
  handle('db:commit', () => databaseHost.commit());
  handle('db:rollback', () => databaseHost.rollback());

  handle('dialog:message', async (event, options = {}) => {
    const buttons = Array.isArray(options.buttons) ? options.buttons.map(String).slice(0, 4) : [];
    const index = (value) => (Number.isInteger(value) && value >= 0 && value < buttons.length ? value : undefined);
    const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: options.type === 'warning' ? 'warning' : 'info',
      title: 'TaskOrg',
      message: String(options.title ?? ''),
      detail: options.message ? String(options.message) : undefined,
      buttons,
      cancelId: index(options.cancelId),
      defaultId: index(options.defaultId),
      noLink: true,
    });
    return response;
  });

  handle('file:save-text', async (event, options = {}) => {
    const defaultName = path.basename(String(options.defaultName ?? 'taskorg-backup.json'));
    const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: options.title ? String(options.title) : undefined,
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [{ name: 'TaskOrg JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) return null;
    // Write next to the target first so an interrupted save never truncates an older backup.
    const temporary = `${filePath}.${process.pid}.tmp`;
    await fs.promises.writeFile(temporary, String(options.content ?? ''), 'utf8');
    await fs.promises.rename(temporary, filePath);
    return filePath;
  });

  handle('file:open-text', async (event, options = {}) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title: options.title ? String(options.title) : undefined,
      defaultPath: app.getPath('documents'),
      properties: ['openFile'],
      filters: [{ name: 'TaskOrg JSON', extensions: ['json'] }, { name: '*', extensions: ['*'] }],
    });
    const filePath = filePaths?.[0];
    if (canceled || !filePath) return null;
    const { size } = await fs.promises.stat(filePath);
    if (size > MAX_BACKUP_BYTES) throw new Error('Backup file is too large');
    return { name: path.basename(filePath), content: await fs.promises.readFile(filePath, 'utf8') };
  });

  handle('secrets:set', (_event, key, value) => { secretStore.set(key, value); });
  handle('secrets:has', (_event, key) => secretStore.has(key));
  handle('secrets:delete', (_event, key) => { secretStore.remove(key); });

  handle('ai:request', async (_event, options = {}) => {
    const rawUrl = String(options.url ?? '');
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new Error('Invalid AI endpoint URL.');
    }
    const isHttps = parsedUrl.protocol === 'https:';
    const host = parsedUrl.hostname;
    const isLocalHttp = parsedUrl.protocol === 'http:' && (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]' ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)
    );
    if (!isHttps && !isLocalHttp) {
      throw new Error('AI endpoints must use HTTPS (or HTTP only on localhost / private LAN for local models).');
    }

    const headers = {};
    if (options.headers && typeof options.headers === 'object') {
      for (const [k, v] of Object.entries(options.headers)) {
        if (ALLOWED_AI_HEADERS.has(k.toLowerCase()) && typeof v === 'string') {
          headers[k] = v;
        }
      }
    }

    const authHeaderName = typeof options.authHeaderName === 'string' ? options.authHeaderName : null;
    if (authHeaderName && ALLOWED_AUTH_HEADERS.has(authHeaderName.toLowerCase())) {
      const apiKey = typeof options.apiKeyOverride === 'string' && options.apiKeyOverride.trim()
        ? options.apiKeyOverride.trim()
        : secretStore.get('ai-api-key');
      if (apiKey) {
        const prefix = typeof options.authHeaderPrefix === 'string' ? options.authHeaderPrefix : '';
        headers[authHeaderName] = `${prefix}${apiKey}`;
      }
    }

    const timeoutMs = Math.min(120_000, Math.max(5_000, Number(options.timeoutMs) || 45_000));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await net.fetch(parsedUrl.toString(), {
        method: 'POST',
        headers,
        body: typeof options.body === 'string' ? options.body : '',
        signal: controller.signal,
      });
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_AI_RESPONSE_BYTES) {
        throw new Error('AI response exceeded maximum allowed size.');
      }
      return { status: response.status, ok: response.ok, bodyText: text };
    } finally {
      clearTimeout(timer);
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 840,
    minWidth: 400,
    minHeight: 620,
    show: false,
    title: 'TaskOrg',
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0B0C12' : '#F6F5FA',
    icon: app.isPackaged ? undefined : path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  const { webContents } = mainWindow;
  webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  webContents.on('will-navigate', (event, url) => {
    if (!isTrustedUrl(url)) event.preventDefault();
  });

  void mainWindow.loadURL(`${APP_ORIGIN}/`);
}

function buildMenu() {
  const develop = !app.isPackaged;
  const view = [
    ...(develop ? [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }] : []),
    { role: 'resetZoom' },
    { role: 'zoomIn' },
    { role: 'zoomOut' },
    { type: 'separator' },
    { role: 'togglefullscreen' },
  ];
  return Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { label: 'View', submenu: view },
  ]);
}
