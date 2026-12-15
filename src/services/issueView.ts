import { findActors } from '../data/actors';
import { listSeeded } from '../data/fixtures';
import type { ProjectSettings } from '../data/settings';
import type { GateValue } from '../engine/gate';
import type { Evaluation } from '../engine/types';
import { getLedger } from '../jira/ledger';
import { resolveNames } from '../jira/users';
import { type Ctx, UserError } from './context';
import type { EvaluatedIssue } from './evaluate';
import { evaluateKeys } from './scan';

export interface IssueView {
  issueKey: string;
  isFixture: boolean;
  isLiveTicket: boolean;
  gate: GateValue;
  evaluations: Evaluation[];
  names: Record<string, string>;
}

/** Collects the pseudonyms a result mentions, so the panel can show names next to its reasons. */
function peopleIn(evaluations: readonly Evaluation[]): string[] {
  return evaluations
    .flatMap((evaluation) => evaluation.checks)
    .flatMap((check) => Object.values(check.detail ?? {}).flat())
    .filter((value): value is string => typeof value === 'string' && value.startsWith('p_'));
}

export async function toIssueView(ctx: Ctx, projectKey: string, issue: EvaluatedIssue): Promise<IssueView> {
  const actors = await findActors(ctx.db, peopleIn(issue.evaluations));
  const seeded = await listSeeded(ctx.db, projectKey);
  return {
    issueKey: issue.evidence.issueKey,
    isFixture: issue.evidence.isFixture,
    isLiveTicket: seeded.some((entry) => entry.kind === 'live' && entry.issueKey === issue.evidence.issueKey),
    gate: issue.gate,
    evaluations: issue.evaluations,
    names: await resolveNames(ctx.jira, actors)
  };
}

/** Evaluates on open. Jira events can arrive three minutes late, and the panel should not wait for them. */
export async function viewIssue(
  ctx: Ctx,
  projectKey: string,
  issueKey: string,
  settings: ProjectSettings
): Promise<IssueView | { isLedger: true }> {
  const ledger = await getLedger(ctx.db, projectKey);
  if (ledger?.issueKey === issueKey) return { isLedger: true };
  const { issues } = await evaluateKeys(ctx, projectKey, settings, [issueKey]);
  const issue = issues[0];
  if (!issue) throw new UserError('VeriGraph cannot read this issue. Check its security level.');
  return toIssueView(ctx, projectKey, issue);
}
