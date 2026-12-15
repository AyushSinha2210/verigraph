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
