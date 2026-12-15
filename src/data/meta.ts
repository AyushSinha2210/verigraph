import { type Db, replaceRows } from './db';

export async function getMeta(db: Db, key: string): Promise<string | null> {
  const rows = await db.query<{ meta_value: string }>('SELECT meta_value FROM app_meta WHERE meta_key = ?', [key]);
  return rows[0]?.meta_value ?? null;
}

export function setMeta(db: Db, key: string, value: string): Promise<void> {
  return replaceRows(db, 'app_meta', ['meta_key', 'meta_value'], [[key, value]]);
}

export async function deleteMeta(db: Db, key: string): Promise<void> {
  await db.query('DELETE FROM app_meta WHERE meta_key = ?', [key]);
}
