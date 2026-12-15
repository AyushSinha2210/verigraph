import type { Db } from '../data/db';
import { currentProjectIssues, forgetIssues } from '../data/evaluations';
import { getMeta, setMeta } from '../data/meta';
import { type ProjectSettings, getSettings } from '../data/settings';
import { type IssueBundle, fetchIssues, scanIssues } from '../jira/issues';
import { getLedger } from '../jira/ledger';
import type { Ctx } from './context';
import { type BatchResult, evaluateBatch } from './evaluate';

export interface JobState {
  kind: 'seed' | 'scan' | 'unseed';
  state: 'running' | 'done' | 'failed';
  at: number;
  message: string;
}

const jobKey = (projectKey: string) => `job:${projectKey}`;

export function setJob(db: Db, projectKey: string, job: JobState): Promise<void> {
  return setMeta(db, jobKey(projectKey), JSON.stringify(job));
}

export async function getJob(db: Db, projectKey: string): Promise<JobState | null> {
  const stored = await getMeta(db, jobKey(projectKey));
  return stored ? (JSON.parse(stored) as JobState) : null;
}

async function withoutLedger(ctx: Ctx, projectKey: string, bundles: IssueBundle[]): Promise<IssueBundle[]> {
  const ledger = await getLedger(ctx.db, projectKey);
  return bundles.filter((bundle) => bundle.issue.id !== ledger?.issueId);
}

/** Evaluates named issues, then once more any change whose approval pattern they altered. */
export async function evaluateKeys(
  ctx: Ctx,
  projectKey: string,
  settings: ProjectSettings,
  issueKeys: readonly string[]
): Promise<BatchResult> {
  const bundles = await fetchIssues(ctx.jira, issueKeys, settings.approverFieldId);
  const result = await evaluateBatch(ctx, projectKey, settings, await withoutLedger(ctx, projectKey, bundles));
  if (result.affectedKeys.length > 0) {
    const followUp = await fetchIssues(ctx.jira, result.affectedKeys, settings.approverFieldId);
    await evaluateBatch(ctx, projectKey, settings, followUp);
  }
  return result;
}

/** Everything is read before anything is judged, so early pages see approvals found on later ones. */
export async function scanProject(ctx: Ctx, projectKey: string): Promise<{ scanned: number; written: number }> {
  const settings = await getSettings(ctx.db, projectKey);
  if (!settings) return { scanned: 0, written: 0 };
  const bundles: IssueBundle[] = [];
  for await (const page of scanIssues(ctx.jira, projectKey, settings.windowDays, settings.approverFieldId)) {
    bundles.push(...page);
  }
  const changes = await withoutLedger(ctx, projectKey, bundles);
  const { written } = await evaluateBatch(ctx, projectKey, settings, changes);
  await removeDeleted(ctx, projectKey, new Set(changes.map((bundle) => bundle.issue.key)), settings);
  return { scanned: changes.length, written };
}

/** Results outside the scan window are kept. Only issues Jira no longer returns are forgotten. */
async function removeDeleted(
  ctx: Ctx,
  projectKey: string,
  scanned: ReadonlySet<string>,
  settings: ProjectSettings
): Promise<void> {
  const unseen = (await currentProjectIssues(ctx.db, projectKey)).filter((key) => !scanned.has(key));
  if (unseen.length === 0) return;
  const existing = await fetchIssues(ctx.jira, unseen, settings.approverFieldId);
  const found = new Set(existing.map((bundle) => bundle.issue.key));
  await forgetIssues(
    ctx.db,
    projectKey,
    unseen.filter((key) => !found.has(key))
  );
}
