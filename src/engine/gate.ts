import { ENGINE_VERSION, type Evaluation, type Reason } from './types';

export const GATE_PROPERTY = 'verigraph.gate';

/** Stored on the issue so the workflow validator can decide without calling the app. */
export interface GateValue {
  v: 1;
  result: 'PASS' | 'FAIL';
  summary: string;
  controls: string[];
  issueUpdated: number;
  evaluatedAt: number;
  engine: string;
}

const SUMMARIES: Partial<Record<Reason, string>> = {
  approver_is_implementer: 'the approver also did the work',
  approver_is_pr_author: 'the approver wrote a linked pull request',
  approver_was_assignee: 'the approver was assigned to this work earlier',
  approval_pending: 'no human approval is recorded yet',
  approval_withdrawn: 'the approval was withdrawn',
  done_without_approval: 'the work was finished without an approval',
  non_human_actor: 'an app or automation rule made the approval',
  unknown_actor_type: 'the approver could not be identified as a person',
  no_implementer: 'nobody is assigned',
  implementer_changed: 'the assignee changed after the approval',
  same_team: 'the approver is on the same team',
  reciprocal_approvals: 'these two people approve each other’s changes',
  approval_cycle: 'the approval is part of an approval ring',
  approver_concentration: 'one approver signs off most of this person’s changes',
  implementer_owns_policy: 'the implementer owns the policy',
  missing_evidence: 'required evidence is missing'
};
