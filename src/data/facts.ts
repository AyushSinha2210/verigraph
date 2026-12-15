import type { Fact, FactStatus } from '../engine/types';
import { type Db, queryIn, replaceRows } from './db';

export type FactType = 'teams' | 'pull_requests' | 'deployments' | 'policy_custody';

export const FACT_TTL_MS = 24 * 60 * 60 * 1000;

export interface FactRecord {
  subjectKey: string;
  factType: FactType;
  status: FactStatus;
  value: unknown;
}

/** User subjects are keyed by pseudonym so the cache never holds an account ID. */
export const subject = {
  user: (pseudonym: string) => `user:${pseudonym}`,
  issue: (issueId: string) => `issue:${issueId}`,
  page: (ari: string) => `page:${ari}`
};

export function saveFacts(db: Db, records: readonly FactRecord[], fetchedByPs: string, now: number): Promise<void> {
  return replaceRows(
    db,
    'graph_facts',
    ['subject_key', 'fact_type', 'value_json', 'status', 'fetched_at', 'fetched_by_ps'],
    records.map((record) => [
      record.subjectKey,
      record.factType,
      JSON.stringify(record.value ?? null),
      record.status,
      now,
      fetchedByPs
    ])
  );
}

interface FactRow {
  subject_key: string;
  fact_type: string;
  value_json: string;
  status: FactStatus;
  fetched_at: number | string;
}

/** Reads cached facts. Anything absent or older than a day is reported as such, never guessed. */
export class FactCache {
  readonly #facts = new Map<string, Fact<unknown>>();

  static async load(db: Db, subjectKeys: readonly string[], now: number): Promise<FactCache> {
    const cache = new FactCache();
    const rows = await queryIn<FactRow>(
      db,
      'SELECT subject_key, fact_type, value_json, status, fetched_at FROM graph_facts WHERE subject_key IN (?*)',
      [],
      [...new Set(subjectKeys)]
    );
    for (const row of rows) {
      const fetchedAt = Number(row.fetched_at);
      const expired = now - fetchedAt > FACT_TTL_MS;
      cache.#facts.set(`${row.subject_key}|${row.fact_type}`, {
        status: expired ? 'expired' : row.status,
        value: expired ? null : JSON.parse(row.value_json),
        fetchedAt
      });
    }
    return cache;
  }

  get<T>(subjectKey: string | null, factType: FactType): Fact<T> {
    const fact = subjectKey ? this.#facts.get(`${subjectKey}|${factType}`) : undefined;
    return (fact as Fact<T> | undefined) ?? { status: 'not_fetched', value: null, fetchedAt: null };
  }
}
