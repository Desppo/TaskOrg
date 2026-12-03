// Contract exposed by desktop/preload.cjs as `window.taskorgDesktop`.

export type BindValue = string | number | null | boolean | Uint8Array | undefined;
export type BindParams = BindValue[] | Record<string, BindValue>;
export type Row = Record<string, unknown>;

export interface DesktopDatabaseBridge {
  open(name: string): Promise<void>;
  exec(sql: string): Promise<void>;
  run(sql: string, params: BindParams): Promise<{ changes: number; lastInsertRowId: number }>;
  get(sql: string, params: BindParams): Promise<Row | null>;
  all(sql: string, params: BindParams): Promise<Row[]>;
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

export interface DesktopMessageOptions {
  title: string;
  message?: string;
  buttons: string[];
  cancelId?: number;
  defaultId?: number;
  type?: 'info' | 'warning';
}

export interface DesktopAIRequestOptions {
  url: string;
  headers: Record<string, string>;
  body: string;
  authHeaderName?: string | null;
  authHeaderPrefix?: string;
  apiKeyOverride?: string;
  timeoutMs?: number;
}

export interface DesktopAIResponse {
  status: number;
  ok: boolean;
  bodyText: string;
}

export interface DesktopBridge {
  platform: string;
  db: DesktopDatabaseBridge;
  dialogs: {
    message(options: DesktopMessageOptions): Promise<number>;
    saveText(options: { defaultName: string; content: string; title?: string }): Promise<string | null>;
    openText(options: { title?: string }): Promise<{ name: string; content: string } | null>;
  };
  secrets: {
    set(key: string, value: string): Promise<void>;
    has(key: string): Promise<boolean>;
    remove(key: string): Promise<void>;
  };
  ai: {
    request(options: DesktopAIRequestOptions): Promise<DesktopAIResponse>;
  };
}

export function getDesktopBridge(): DesktopBridge | null {
  const candidate = (globalThis as { taskorgDesktop?: DesktopBridge }).taskorgDesktop;
  return candidate ?? null;
}

export function requireDesktopBridge(): DesktopBridge {
  const bridge = getDesktopBridge();
  if (!bridge) throw new Error('TaskOrg desktop runtime is not available. Open the app with Electron (npm run desktop).');
  return bridge;
}
