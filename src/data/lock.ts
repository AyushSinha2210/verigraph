import { type Db, insertRows } from './db';
import { deleteMeta, getMeta } from './meta';

/** Longer than any snapshot takes, so only an interrupted run can leave a lock this old. */
const STALE_MS = 5 * 60_000;

export class LockedError extends Error {
  constructor() {
    super('Another snapshot is being taken. Try again in a minute.');
    this.name = 'LockedError';
  }
}

/** The primary key makes the insert atomic: of two callers, only one can create the row. */
async function acquire(db: Db, key: string, now: number): Promise<void> {
  const holder = await getMeta(db, key);
  if (holder !== null) {
    if (now - Number(holder) < STALE_MS) throw new LockedError();
    await db.query('DELETE FROM app_meta WHERE meta_key = ? AND meta_value = ?', [key, holder]);
  }
  try {
    await insertRows(db, 'app_meta', ['meta_key', 'meta_value'], [[key, String(now)]]);
  } catch (error) {
    if ((await getMeta(db, key)) !== null) throw new LockedError();
    throw error;
  }
}

/** Keeps the snapshot chain single-file. A fork would look exactly like tampering. */
export async function withProjectLock<T>(
  db: Db,
  projectKey: string,
  now: number,
  action: () => Promise<T>
): Promise<T> {
  const key = `lock:${projectKey}`;
  await acquire(db, key, now);
  try {
    return await action();
  } finally {
    await deleteMeta(db, key);
  }
}
