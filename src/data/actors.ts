import type { Pseudonymiser } from '../core/pseudonym';
import { type Db, queryIn, replaceRows } from './db';

export const DEMO_ACCOUNT_PREFIX = 'demo:';

export interface ActorRow {
  pseudonym: string;
  accountId: string;
  isDemo: boolean;
}

/** Stores new identities. Erased people stay erased even if their old changes are scanned again. */
export async function registerActors(db: Db, pseudonymiser: Pseudonymiser, now: number): Promise<void> {
  const seen = pseudonymiser.seen();
  const ids = seen.map((actor) => actor.pseudonym);
  const [known, erased] = await Promise.all([
    queryIn<{ pseudonym: string }>(db, 'SELECT pseudonym FROM actor_map WHERE pseudonym IN (?*)', [], ids),
    queryIn<{ pseudonym: string }>(db, 'SELECT pseudonym FROM actor_tombstones WHERE pseudonym IN (?*)', [], ids)
  ]);
  const skip = new Set([...known, ...erased].map((row) => row.pseudonym));
  await replaceRows(
    db,
    'actor_map',
    ['pseudonym', 'account_id', 'is_demo', 'created_at'],
    seen
      .filter((actor) => !skip.has(actor.pseudonym))
      .map((actor) => [
        actor.pseudonym,
        actor.accountId,
        actor.accountId.startsWith(DEMO_ACCOUNT_PREFIX) ? 1 : 0,
        now
      ])
  );
}

export async function findActors(db: Db, pseudonyms: readonly string[]): Promise<ActorRow[]> {
  const rows = await queryIn<{ pseudonym: string; account_id: string; is_demo: number }>(
    db,
    'SELECT pseudonym, account_id, is_demo FROM actor_map WHERE pseudonym IN (?*)',
    [],
    [...new Set(pseudonyms)]
  );
  return rows.map((row) => ({
    pseudonym: row.pseudonym,
    accountId: row.account_id,
    isDemo: Number(row.is_demo) === 1
  }));
}

/** Everyone whose identity is stored and must be covered by the personal data report. */
export async function listReportableActors(
  db: Db
): Promise<{ pseudonym: string; accountId: string; createdAt: number }[]> {
  const rows = await db.query<{ pseudonym: string; account_id: string; created_at: number | string }>(
    'SELECT pseudonym, account_id, created_at FROM actor_map WHERE is_demo = 0'
  );
  return rows.map((row) => ({
    pseudonym: row.pseudonym,
    accountId: row.account_id,
    createdAt: Number(row.created_at)
  }));
}
