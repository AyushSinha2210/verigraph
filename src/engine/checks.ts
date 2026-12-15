import { type GraphAnalysis, edgeId } from './approvalGraph';
import type { CheckId, CheckResult, Control, Evidence, Fact, GraphFacts, Policy, Ps, Reason, Verdict } from './types';

export interface CheckInput {
  control: Control;
  evidence: Evidence;
  facts: GraphFacts;
  policy: Policy;
  graph: GraphAnalysis;
  now: number;
}

type Outcome = Omit<CheckResult, 'id'>;

const pass: Outcome = { verdict: 'PASS', reason: null };

function outcome(verdict: Verdict, reason: Reason, detail?: CheckResult['detail']): Outcome {
  return detail ? { verdict, reason, detail } : { verdict, reason };
}

const FACT_REASONS: Record<Exclude<Fact<unknown>['status'], 'ok' | 'empty'>, Reason> = {
  not_fetched: 'graph_not_fetched',
  expired: 'graph_expired',
  scope_missing: 'graph_scope_missing',
  consent_missing: 'graph_consent_missing',
  rate_limited: 'graph_rate_limited',
  error: 'graph_error'
};

/** Returns why a fact cannot be used. A missing fact is never treated as a pass. */
function unusable(fact: Fact<unknown>, whenEmpty: Reason): Outcome | null {
  if (fact.status === 'ok') return null;
  return outcome('UNVERIFIED', fact.status === 'empty' ? whenEmpty : FACT_REASONS[fact.status]);
}

/** The person whose work was approved, at the moment it was approved. */
export function implementerOf(evidence: Evidence): Ps | null {
  return evidence.implementerAtApprovalPs ?? evidence.implementerPs;
}

/** Shared by every check that needs a human approver and an implementer. */
function missingParty(evidence: Evidence): Outcome | null {
  if (evidence.approvalProblem) return outcome('UNVERIFIED', evidence.approvalProblem);
  if (!evidence.approval) {
    return evidence.isDone ? outcome('FAIL', 'done_without_approval') : outcome('UNVERIFIED', 'approval_pending');
  }
  return implementerOf(evidence) ? null : outcome('UNVERIFIED', 'no_implementer');
}
