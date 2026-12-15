export const ENGINE_VERSION = '1.0.0';

/** Pseudonym of an account. The engine never sees raw account IDs. */
export type Ps = string;

export type Verdict = 'PASS' | 'FAIL' | 'DRIFT' | 'UNVERIFIED';

export type CheckId = 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'GATES' | 'POLICY_AGE';

export type Reason =
  | 'approver_is_implementer'
  | 'approver_is_pr_author'
  | 'approver_was_assignee'
  | 'approval_pending'
  | 'approval_withdrawn'
  | 'done_without_approval'
  | 'non_human_actor'
  | 'unknown_actor_type'
  | 'no_implementer'
  | 'implementer_changed'
  | 'no_linked_prs'
  | 'pr_author_unresolved'
  | 'same_team'
  | 'no_teams_found'
  | 'reciprocal_approvals'
  | 'approval_cycle'
  | 'approver_concentration'
  | 'implementer_owns_policy'
  | 'no_policy_owner'
  | 'no_policy_mapped'
  | 'missing_evidence'
  | 'policy_stale'
  | 'policy_review_date_missing'
  | 'graph_not_fetched'
  | 'graph_expired'
  | 'graph_scope_missing'
  | 'graph_consent_missing'
  | 'graph_rate_limited'
  | 'graph_error';

export type FactStatus = 'ok' | 'empty' | 'scope_missing' | 'consent_missing' | 'rate_limited' | 'error';

/** A Teamwork Graph fact plus how we came by it. `not_fetched` and `expired` are derived on read. */
export interface Fact<T> {
  status: FactStatus | 'not_fetched' | 'expired';
  value: T | null;
  fetchedAt: number | null;
}

export interface PullRequest {
  id: string;
  authorPs: Ps | null;
}

export interface PolicyCustody {
  owners: Ps[];
  contributors: Ps[];
}

export interface Approval {
  approverPs: Ps;
  at: number | null;
  source: 'changelog' | 'field' | 'fixture';
}

export type EvidenceGate = 'description' | 'attachment' | 'linked_issue' | 'fix_version';

export interface Evidence {
  issueId: string;
  issueKey: string;
  issueType: string;
  updatedAt: number;
  isDone: boolean;
  implementerPs: Ps | null;
  implementerAtApprovalPs: Ps | null;
  priorAssigneePs: Ps[];
  approval: Approval | null;
  /** Why there is no usable approval, when the changelog shows one that cannot count. */
  approvalProblem: 'non_human_actor' | 'unknown_actor_type' | 'approval_withdrawn' | null;
  gates: Record<EvidenceGate, boolean>;
  isFixture: boolean;
}

export interface GraphFacts {
  pullRequests: Fact<PullRequest[]>;
  implementerTeams: Fact<string[]>;
  approverTeams: Fact<string[]>;
}

export interface Policy {
  pageAri: string | null;
  reviewedAt: number | null;
  custody: Fact<PolicyCustody>;
}

export interface Control {
  code: string;
  framework: string;
  clause: string;
  title: string;
  checks: CheckId[];
  evidenceGates: EvidenceGate[];
  maxPolicyAgeDays: number | null;
}

export interface CheckResult {
  id: CheckId;
  verdict: Verdict;
  reason: Reason | null;
  /** Extra facts for the reader. Any people in here are pseudonyms. */
  detail?: Record<string, string | number | string[]>;
}

export interface Evaluation {
  controlCode: string;
  result: Verdict;
  checks: CheckResult[];
}
