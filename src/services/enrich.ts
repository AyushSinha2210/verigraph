import { Pseudonymiser } from '../core/pseudonym';
import { findActors, registerActors } from '../data/actors';
import { loadControls } from '../data/controls';
import { saveFacts } from '../data/facts';
import type { ProjectSettings } from '../data/settings';
import { implementerOf } from '../engine/checks';
import type { GraphClient } from '../graph/client';
import { fetchGraphFacts } from '../graph/enrich';
import type { Ctx } from './context';
import type { BatchResult } from './evaluate';
import { evaluateKeys } from './scan';

export interface EnrichResult {
  fetched: number;
  statuses: Record<string, number>;
}

/** Keeps one call under Forge's 25 second limit at the graph's pace of a few requests per second. */
export const MAX_ISSUES_PER_CALL = 10;

/**
 * Fills the graph cache for some issues as the person viewing them, then judges the issues again.
 * Scheduled scans cannot do this, because the graph only answers when a person is present.
 */
export async function enrichIssues(
  ctx: Ctx,
  graph: GraphClient,
  request: { projectKey: string; issueKeys: string[]; cloudId: string; accountId: string },
  settings: ProjectSettings
): Promise<{ result: BatchResult; enrich: EnrichResult }> {
  const { projectKey, cloudId, accountId } = request;
  const issueKeys = request.issueKeys.slice(0, MAX_ISSUES_PER_CALL);
  const first = await evaluateKeys(ctx, projectKey, settings, issueKeys);
  const real = first.issues.filter((issue) => !issue.evidence.isFixture);

  const pseudonyms = real.flatMap(({ evidence }) => [implementerOf(evidence), evidence.approval?.approverPs]);
  const actors = await findActors(
    ctx.db,
    pseudonyms.filter((ps): ps is string => Boolean(ps))
  );
  const controls = await loadControls(ctx.db, projectKey);
  const people = new Pseudonymiser(ctx.salt);
  const records = await fetchGraphFacts(
    graph,
    {
      cloudId,
      issueIds: real.map((issue) => issue.evidence.issueId),
      accountIds: actors.map((actor) => actor.accountId),
      policyPageAris: controls.flatMap(({ scope }) => (scope.policyPageAri ? [scope.policyPageAri] : []))
    },
    people
  );
  await registerActors(ctx.db, people, ctx.now());
  await saveFacts(ctx.db, records, people.of(accountId), ctx.now());

  const statuses: Record<string, number> = {};
  for (const record of records) statuses[record.status] = (statuses[record.status] ?? 0) + 1;
  return {
    result: await evaluateKeys(ctx, projectKey, settings, issueKeys),
    enrich: { fetched: records.length, statuses }
  };
}
