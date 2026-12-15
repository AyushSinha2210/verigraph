import type { CheckId, CheckResult, EvidenceGate, Reason, Verdict } from '../../../../src/engine/types';
import { formatDate, nameOf } from './format';

export const VERDICTS: Record<Verdict, { label: string; icon: string; meaning: string }> = {
  PASS: { label: 'Pass', icon: '✓', meaning: 'The evidence shows the control was met.' },
  FAIL: { label: 'Fail', icon: '✕', meaning: 'The evidence shows the control was not met.' },
  DRIFT: { label: 'Drift', icon: '!', meaning: 'The control was met, but something changed afterwards.' },
  UNVERIFIED: { label: 'Unverified', icon: '?', meaning: 'Evidence is missing, so nothing is claimed.' }
};

export const CHECK_NAMES: Record<CheckId, string> = {
  I1: 'Different person approved',
  I2: 'Approver did not write the code',
  I3: 'Approver is on another team',
  I4: 'No approval ring',
  I5: 'Policy has an independent owner',
  GATES: 'Required evidence attached',
  POLICY_AGE: 'Policy review is current'
};

const GATE_NAMES: Record<EvidenceGate, string> = {
  description: 'a description',
  attachment: 'an attachment',
  linked_issue: 'a linked issue',
  fix_version: 'a fix version'
};

export const REASONS: Record<Reason, string> = {
  approver_is_implementer: 'The person who did the work also approved it.',
  approver_is_pr_author: 'The approver wrote a linked pull request.',
  approver_was_assignee: 'The approver was assigned to this work before approving it.',
  approval_pending: 'Nobody has approved this change yet.',
  approval_withdrawn: 'The change went back to an earlier status after it was approved.',
  done_without_approval: 'The work was finished without an approval.',
  non_human_actor: 'An app or automation rule made the approval, not a person.',
  unknown_actor_type: 'Jira does not say whether a person made the approval.',
  no_implementer: 'Nobody is assigned, so the implementer is unknown.',
  implementer_changed: 'The assignee changed after the approval.',
  no_linked_prs: 'No pull request is linked to this issue.',
  pr_author_unresolved: 'A pull request author has no matching Atlassian account.',
  same_team: 'The approver and the implementer share a team.',
  no_teams_found: 'One of the two people is on no team you can see.',
  reciprocal_approvals: 'These two people approve each other’s changes.',
  approval_cycle: 'Three people approve each other’s changes in a circle.',
  approver_concentration: 'One approver signs off most of this person’s changes.',
  implementer_owns_policy: 'The implementer owns the policy this change must follow.',
  no_policy_owner: 'The policy page has no owner you can see.',
  no_policy_mapped: 'No policy page is linked to this control.',
  missing_evidence: 'Required evidence is missing.',
  policy_stale: 'The policy has not been reviewed recently enough.',
  policy_review_date_missing: 'No review date is set for the policy.',
  graph_not_fetched: 'Teamwork Graph has not been read for this change yet.',
  graph_expired: 'The Teamwork Graph data is more than a day old.',
  graph_scope_missing: 'An admin has not granted access to this Teamwork Graph data.',
  graph_consent_missing: 'Teamwork Graph is not connected.',
  graph_rate_limited: 'Teamwork Graph was busy. Try again in a minute.',
  graph_error: 'Teamwork Graph did not answer.'
};

/** Adds the names and numbers behind a reason when the check recorded them. */
export function explain(check: CheckResult, names: Record<string, string>): string {
  const { detail, reason } = check;
  const person = (value: unknown) => nameOf(names, String(value));
  switch (reason) {
    case null:
      return detail?.approver ? `${person(detail.approver)} approved the work of ${person(detail.implementer)}.` : '';
    case 'approver_is_implementer':
      return `${person(detail?.approver)} did the work and also approved it.`;
    case 'reciprocal_approvals':
    case 'approval_cycle': {
      const people = (detail?.actors as string[]).map(person);
      return `${new Intl.ListFormat('en').format(people)} approve each other’s changes.`;
    }
    case 'approver_concentration': {
      const [implementer, approver] = detail?.actors as [string, string];
      return `${person(approver)} approved ${detail?.sharePercent}% of the changes ${person(implementer)} made.`;
    }
    case 'missing_evidence': {
      const items = (detail?.missing as EvidenceGate[]).map((gate) => GATE_NAMES[gate]);
      return `This change still needs ${new Intl.ListFormat('en').format(items)}.`;
    }
    case 'policy_stale':
      return `The policy was last reviewed on ${formatDate(Number(detail?.reviewedAt))}.`;
    default:
      return REASONS[reason];
  }
}
