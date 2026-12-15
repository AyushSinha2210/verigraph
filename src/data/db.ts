export type SqlValue = string | number | null;

/** The only database surface the app uses, so tests can run the same SQL on SQLite. */
export interface Db {
  query<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>;
}

/** Keeps each multi-row statement well under Forge SQL's 1 MiB request limit. */
const ROWS_PER_STATEMENT = 100;

async function writeRows(
  db: Db,
  verb: 'REPLACE' | 'INSERT',
  table: string,
  columns: readonly string[],
  rows: readonly SqlValue[][]
): Promise<void> {
  const group = `(${columns.map(() => '?').join(', ')})`;
  for (let i = 0; i < rows.length; i += ROWS_PER_STATEMENT) {
    const chunk = rows.slice(i, i + ROWS_PER_STATEMENT);
    await db.query(
      `${verb} INTO ${table} (${columns.join(', ')}) VALUES ${chunk.map(() => group).join(', ')}`,
      chunk.flat()
    );
  }
}

export function replaceRows(db: Db, table: string, columns: readonly string[], rows: readonly SqlValue[][]) {
  return writeRows(db, 'REPLACE', table, columns, rows);
}

/** Fails on a duplicate key, which is what protects the snapshot chain from concurrent writers. */
export function insertRows(db: Db, table: string, columns: readonly string[], rows: readonly SqlValue[][]) {
  return writeRows(db, 'INSERT', table, columns, rows);
}

/** Runs a query with an IN list in chunks and joins the results. `sql` must contain `(?*)` once, last. */
export async function queryIn<Row>(
  db: Db,
  sql: string,
  before: SqlValue[],
  values: readonly string[]
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let i = 0; i < values.length; i += 500) {
    const chunk = values.slice(i, i + 500);
    const expanded = sql.replace('(?*)', `(${chunk.map(() => '?').join(', ')})`);
    rows.push(...(await db.query<Row>(expanded, [...before, ...chunk])));
  }
  return rows;
}
