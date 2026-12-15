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
