import sql from '@forge/sql';
import type { Db, SqlValue } from './db';

export const forgeDb: Db = {
  async query<Row>(text: string, params: SqlValue[] = []): Promise<Row[]> {
    const result = await sql.prepare<Row>(text).bindParams(...params).execute();
    return Array.isArray(result.rows) ? (result.rows as Row[]) : [];
  }
};
