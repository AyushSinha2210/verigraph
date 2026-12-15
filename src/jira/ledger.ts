import { type AnchorEntry, type AnchorMessage, compareHistoryIds, formatAnchor, parseAnchor } from '../core/anchor';
import type { Db } from '../data/db';
import { getMeta, setMeta } from '../data/meta';
import { actorKind } from '../engine/extract';
import { type RawHistory, toEpoch, toLabel } from '../engine/raw';
import { type Jira, JiraError } from './client';
import { defaultIssueType, toAdf } from './project';

/** Module key of the read-only custom field in manifest.yml. */
export const LEDGER_FIELD_KEY = 'ledger-anchor';

const SUMMARY = 'VeriGraph Audit Ledger';

export interface Ledger {
  issueId: string;
  issueKey: string;
}

const metaKey = (projectKey: string) => `ledger:${projectKey}`;

export async function getLedger(db: Db, projectKey: string): Promise<Ledger | null> {
  const stored = await getMeta(db, metaKey(projectKey));
  return stored ? (JSON.parse(stored) as Ledger) : null;
}

async function ledgerExists(jira: Jira, ledger: Ledger): Promise<boolean> {
  try {
    await jira.request('GET', `/rest/api/3/issue/${ledger.issueId}?fields=summary`);
    return true;
  } catch (error) {
    if (error instanceof JiraError && error.status === 404) return false;
    throw error;
  }
}
