import { DatabaseSync } from 'node:sqlite';
import { seedControls } from '../src/data/controls';
import type { Db, SqlValue } from '../src/data/db';
import { MIGRATIONS } from '../src/data/migrations';
import { DEFAULT_SETTINGS, type ProjectSettings, saveSettings } from '../src/data/settings';
import type { RawHistory, RawUser } from '../src/engine/raw';
import type { Control, Evidence, GraphFacts, Policy } from '../src/engine/types';
import { type Jira, JiraError, type Method } from '../src/jira/client';
import type { Ctx } from '../src/services/context';

export const NOW = Date.UTC(2026, 11, 15, 12);
export const DAY = 86_400_000;
export const PROJECT = 'PAY';

/** Runs the production SQL unchanged. The app only uses statements MySQL and SQLite both accept. */
export function createEmptyDb(): Db {
  const database = new DatabaseSync(':memory:');
  return {
    async query<Row>(sql: string, params: SqlValue[] = []): Promise<Row[]> {
      const statement = database.prepare(sql);
      if (/^\s*SELECT/i.test(sql)) return statement.all(...params).map((row) => ({ ...row })) as Row[];
      statement.run(...params);
      return [];
    }
  };
}

export async function createDb(): Promise<Db> {
  const db = createEmptyDb();
  for (const [, ddl] of MIGRATIONS) await db.query(ddl);
  return db;
}

export const person = (name: string): RawUser => ({ accountId: `acc-${name}`, accountType: 'atlassian' });
export const APP: RawUser = { accountId: 'acc-app', accountType: 'app' };

const PROJECT_STATUSES = [
  {
    subtask: false,
    statuses: [
      { name: 'To Do', statusCategory: { key: 'new' } },
      { name: 'In Review', statusCategory: { key: 'indeterminate' } },
      { name: 'Approved', statusCategory: { key: 'indeterminate' } },
      { name: 'Done', statusCategory: { key: 'done' } }
    ]
  }
];

interface FakeIssue {
  id: string;
  key: string;
  fields: Record<string, unknown>;
  properties: Record<string, unknown>;
  histories: RawHistory[];
}
