import type { SqlValue } from '../../src/data/db';
import { database } from '../world';

export default {
  prepare: (query: string) => ({
    bindParams: (...params: SqlValue[]) => ({ execute: async () => ({ rows: await database.query(query, params) }) })
  })
};

const pending = new Map<string, string>();

export const migrationRunner = {
  enqueue: (name: string, ddl: string) => void pending.set(name, ddl),
  run: async () => {
    for (const ddl of pending.values()) await database.query(ddl);
  }
};
