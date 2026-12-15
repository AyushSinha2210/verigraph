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
