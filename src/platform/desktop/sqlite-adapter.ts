import type { BindParams, BindValue, DesktopDatabaseBridge } from './bridge';

type Params = BindValue[] | [BindParams];

export interface DesktopDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: Params): Promise<{ changes: number; lastInsertRowId: number }>;
  getFirstAsync<T>(source: string, ...params: Params): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: Params): Promise<T[]>;
  withExclusiveTransactionAsync(task: (transaction: DesktopDatabase) => Promise<void>): Promise<void>;
}

// expo-sqlite accepts `run(sql, a, b)`, `run(sql, [a, b])` and `run(sql, { $a: a })`.
function toBindParams(params: Params): BindParams {
  const [first] = params;
  if (params.length === 1 && first !== null && typeof first === 'object' && !(first instanceof Uint8Array)) {
    return first as BindParams;
  }
  return params as BindValue[];
}

/**
 * The desktop host keeps a single SQLite connection, so exclusivity is enforced
 * here: while a transaction runs, statements from the rest of the app wait for
 * it instead of silently becoming part of it. Inside the transaction callback,
 * use the `transaction` argument (as with expo-sqlite), never the outer database.
 */
export function createDesktopDatabase(bridge: DesktopDatabaseBridge): DesktopDatabase {
  let tail: Promise<unknown> = Promise.resolve();
  function exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.catch(() => undefined);
    return result;
  }

  function statements(schedule: <T>(work: () => Promise<T>) => Promise<T>) {
    return {
      execAsync: (source: string) => schedule(() => bridge.exec(source)),
      runAsync: (source: string, ...params: Params) => schedule(() => bridge.run(source, toBindParams(params))),
      getFirstAsync: <T>(source: string, ...params: Params) => schedule(async () => (await bridge.get(source, toBindParams(params))) as T | null),
      getAllAsync: <T>(source: string, ...params: Params) => schedule(async () => (await bridge.all(source, toBindParams(params))) as T[]),
    };
  }

  const inTransaction = <T>(work: () => Promise<T>) => work();
  const transaction: DesktopDatabase = {
    ...statements(inTransaction),
    withExclusiveTransactionAsync: () => Promise.reject(new Error('Nested transactions are not supported')),
  };

  return {
    ...statements(exclusive),
    withExclusiveTransactionAsync: (task) => exclusive(async () => {
      await bridge.begin();
      try {
        await task(transaction);
        await bridge.commit();
      } catch (error) {
        await bridge.rollback().catch(() => undefined);
        throw error;
      }
    }),
  };
}
