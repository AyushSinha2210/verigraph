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
