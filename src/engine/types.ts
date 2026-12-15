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
