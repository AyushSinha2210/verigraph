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
    return outcome('UNVERIFIED', evidence.isDone ? 'done_without_approval' : 'approval_pending');
  }
  return implementerOf(evidence) ? null : outcome('UNVERIFIED', 'no_implementer');
}

/** I1: the human who approved is neither the assignee nor a pull request author. */
function distinctHumanActor({ evidence, facts }: CheckInput): Outcome {
  const missing = missingParty(evidence);
  // Only this check fails for a missing approval. The others cannot tell, and one cause is one finding.
  if (missing?.reason === 'done_without_approval') return { ...missing, verdict: 'FAIL' };
  if (missing) return missing;
  const { approverPs, source } = evidence.approval!;
  const people = { approver: approverPs, implementer: implementerOf(evidence)!, source };

  if (approverPs === evidence.implementerAtApprovalPs || approverPs === evidence.implementerPs) {
    return outcome('FAIL', 'approver_is_implementer', people);
  }
  if (facts.pullRequests.value?.some((pr) => pr.authorPs === approverPs)) {
    return outcome('FAIL', 'approver_is_pr_author', people);
  }
  // Handing a ticket over right before approving it is a known way around a plain assignee check.
  if (evidence.priorAssigneePs.includes(approverPs)) return outcome('UNVERIFIED', 'approver_was_assignee', people);
  if (evidence.implementerAtApprovalPs !== evidence.implementerPs) {
    return outcome('DRIFT', 'implementer_changed', people);
  }
  return { ...pass, detail: people };
}

/** I2: the approver did not write any linked pull request. */
function notSelfReviewed({ evidence, facts }: CheckInput): Outcome {
  const missing = missingParty(evidence);
  if (missing) return missing;
  const unavailable = unusable(facts.pullRequests, 'no_linked_prs');
  if (unavailable) return unavailable;

  const pullRequests = facts.pullRequests.value ?? [];
  const own = pullRequests.filter((pr) => pr.authorPs === evidence.approval!.approverPs);
  if (own.length > 0) return outcome('FAIL', 'approver_is_pr_author', { pullRequests: own.map((pr) => pr.id) });
  if (pullRequests.some((pr) => pr.authorPs === null)) return outcome('UNVERIFIED', 'pr_author_unresolved');
  return pass;
}

/** I3: the approver shares no team with the implementer. */
function teamIndependence({ evidence, facts }: CheckInput): Outcome {
  const missing = missingParty(evidence);
  if (missing) return missing;
  const unavailable =
    unusable(facts.implementerTeams, 'no_teams_found') ?? unusable(facts.approverTeams, 'no_teams_found');
  if (unavailable) return unavailable;

  const approverTeams = new Set(facts.approverTeams.value);
  const shared = facts.implementerTeams.value!.filter((team) => approverTeams.has(team));
  return shared.length > 0 ? outcome('FAIL', 'same_team', { teams: shared }) : pass;
}

/** I4: this approval is not part of a ring, a short cycle or an approver monopoly. */
function noApprovalRing({ evidence, graph }: CheckInput): Outcome {
  const missing = missingParty(evidence);
  if (missing) return missing;
  const finding = graph.flagged.get(edgeId(implementerOf(evidence)!, evidence.approval!.approverPs));
  if (!finding) return pass;
  const detail: NonNullable<CheckResult['detail']> = { actors: finding.actors };
  if (finding.share !== undefined) detail.sharePercent = Math.round(finding.share * 100);
  return outcome('FAIL', finding.reason, detail);
}

/** I5: the policy has an owner, and that owner is not the implementer. */
function policyCustody({ evidence, policy }: CheckInput): Outcome {
  if (!policy.pageAri) return outcome('UNVERIFIED', 'no_policy_mapped');
  const unavailable = unusable(policy.custody, 'no_policy_owner');
  if (unavailable) return unavailable;
  const implementer = implementerOf(evidence);
  if (!implementer) return outcome('UNVERIFIED', 'no_implementer');

  const { owners, contributors } = policy.custody.value!;
  if (owners.length === 0) return outcome('UNVERIFIED', 'no_policy_owner');
  if (owners.includes(implementer)) return outcome('FAIL', 'implementer_owns_policy', { implementer });
  return contributors.includes(implementer) ? { ...pass, detail: { editedBy: implementer } } : pass;
}

function evidenceGates({ control, evidence }: CheckInput): Outcome {
  const missing = control.evidenceGates.filter((gate) => !evidence.gates[gate]);
  return missing.length > 0 ? outcome('FAIL', 'missing_evidence', { missing }) : pass;
}

const DAY = 86_400_000;

function policyAge({ control, policy, now }: CheckInput): Outcome {
  if (control.maxPolicyAgeDays === null) return pass;
  if (policy.reviewedAt === null) return outcome('UNVERIFIED', 'policy_review_date_missing');
  // Reporting the review date, not the age, keeps the result stable from one day to the next.
  const stale = now - policy.reviewedAt > control.maxPolicyAgeDays * DAY;
  return stale
    ? outcome('DRIFT', 'policy_stale', { reviewedAt: policy.reviewedAt, maxAgeDays: control.maxPolicyAgeDays })
    : pass;
}

export const CHECKS: Record<CheckId, (input: CheckInput) => Outcome> = {
  I1: distinctHumanActor,
  I2: notSelfReviewed,
  I3: teamIndependence,
  I4: noApprovalRing,
  I5: policyCustody,
  GATES: evidenceGates,
  POLICY_AGE: policyAge
};
