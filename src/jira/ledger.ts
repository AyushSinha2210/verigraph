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

export async function ensureLedger(db: Db, jira: Jira, projectKey: string): Promise<Ledger> {
  const existing = await getLedger(db, projectKey);
  if (existing && (await ledgerExists(jira, existing))) return existing;

  const created = await jira.request<{ id: string; key: string }>('POST', '/rest/api/3/issue', {
    fields: {
      project: { key: projectKey },
      issuetype: { id: await defaultIssueType(jira, projectKey) },
      summary: SUMMARY,
      description: toAdf(
        'VeriGraph writes the fingerprint of each audit snapshot to this issue. Its history is the independent record that auditors compare against.',
        'Do not delete this issue. Without it, earlier snapshots can no longer be checked against Jira.'
      )
    }
  });
  const ledger = { issueId: created.id, issueKey: created.key };
  await setMeta(db, metaKey(projectKey), JSON.stringify(ledger));
  return ledger;
}

/** Jira names a Forge field after the app, the environment and the module key, so look it up by suffix. */
async function ledgerFieldId(db: Db, jira: Jira): Promise<string | null> {
  const cached = await getMeta(db, 'ledger-field');
  if (cached) return cached;
  const fields = await jira.request<{ id: string; schema?: { custom?: string } }[]>('GET', '/rest/api/3/field');
  const field = fields.find((candidate) => candidate.schema?.custom?.endsWith(`/static/${LEDGER_FIELD_KEY}`));
  if (field) await setMeta(db, 'ledger-field', field.id);
  return field?.id ?? null;
}

function toEntry(history: RawHistory): AnchorEntry | null {
  // Anyone who can edit the issue could type a fake anchor, so only the app's own entries count.
  if (actorKind(history.author) !== 'non_human') return null;
  for (const item of history.items) {
    const message = parseAnchor(toLabel(item)) ?? parseAnchor(item.to ?? '');
    if (message) return { historyId: history.id, createdAt: toEpoch(history.created), message };
  }
  return null;
}

export async function readAnchors(jira: Jira, ledger: Ledger): Promise<AnchorEntry[]> {
  const entries: AnchorEntry[] = [];
  let startAt = 0;
  for (;;) {
    const page = await jira.request<{ values: RawHistory[]; isLast: boolean }>(
      'GET',
      `/rest/api/3/issue/${ledger.issueId}/changelog?startAt=${startAt}&maxResults=100`
    );
    for (const history of page.values) {
      const entry = toEntry(history);
      if (entry) entries.push(entry);
    }
    if (page.isLast || page.values.length === 0) break;
    startAt += page.values.length;
  }
  return entries.sort((a, b) => compareHistoryIds(a.historyId, b.historyId));
}

async function findEntry(jira: Jira, ledger: Ledger, text: string): Promise<AnchorEntry | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    const entries = await readAnchors(jira, ledger);
    const entry = entries.find((candidate) => formatAnchor(candidate.message) === text);
    if (entry) return entry;
  }
  return null;
}

/** Returns false when the field cannot be used here, so the caller can fall back to the summary. */
async function writeField(db: Db, jira: Jira, ledger: Ledger, text: string): Promise<boolean> {
  const fieldId = await ledgerFieldId(db, jira);
  if (!fieldId) return false;
  try {
    await jira.request('PUT', `/rest/api/3/app/field/${fieldId}/value?generateChangelog=true`, {
      updates: [{ issueIds: [Number(ledger.issueId)], value: text }]
    });
    return true;
  } catch (error) {
    if (error instanceof JiraError && error.status < 500) return false;
    throw error;
  }
}

/**
 * Writes one anchor and returns the history entry Jira created for it.
 * The summary is the fallback because every project has it and Jira always logs changes to it.
 */
export async function writeAnchor(db: Db, jira: Jira, ledger: Ledger, message: AnchorMessage): Promise<AnchorEntry> {
  const text = formatAnchor(message);
  if (await writeField(db, jira, ledger, text)) {
    const entry = await findEntry(jira, ledger, text);
    if (entry) return entry;
  }
  await jira.request('PUT', `/rest/api/3/issue/${ledger.issueId}`, { fields: { summary: `${SUMMARY} ${text}` } });
  const entry = await findEntry(jira, ledger, text);
  if (!entry) throw new Error('Jira did not record the anchor in the ledger history');
  return entry;
}
