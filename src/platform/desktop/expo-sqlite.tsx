// Desktop (web build) stand-in for `expo-sqlite`, wired in by metro.config.js.
// It exposes the subset TaskOrg uses, backed by the SQLite file that the
// Electron main process keeps in the user's profile folder.
import { createContext, use, useContext, type ReactNode } from 'react';
import { requireDesktopBridge } from './bridge';
import { createDesktopDatabase, type DesktopDatabase } from './sqlite-adapter';

export type SQLiteDatabase = DesktopDatabase;

const DatabaseContext = createContext<SQLiteDatabase | null>(null);
const openDatabases = new Map<string, Promise<SQLiteDatabase>>();

function openDatabase(name: string, onInit?: (db: SQLiteDatabase) => Promise<void>): Promise<SQLiteDatabase> {
  let pending = openDatabases.get(name);
  if (!pending) {
    pending = (async () => {
      const bridge = requireDesktopBridge();
      await bridge.db.open(name);
      const db = createDesktopDatabase(bridge.db);
      await onInit?.(db);
      return db;
    })();
    openDatabases.set(name, pending);
  }
  return pending;
}

export function SQLiteProvider({
  databaseName,
  onInit,
  children,
}: {
  databaseName: string;
  onInit?: (db: SQLiteDatabase) => Promise<void>;
  useSuspense?: boolean;
  children: ReactNode;
}) {
  // Always suspends while opening/migrating; errors reach the nearest error boundary.
  const db = use(openDatabase(databaseName, onInit));
  return <DatabaseContext.Provider value={db}>{children}</DatabaseContext.Provider>;
}

export function useSQLiteContext(): SQLiteDatabase {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('useSQLiteContext must be used within SQLiteProvider');
  return db;
}
