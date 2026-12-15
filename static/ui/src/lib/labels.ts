import type { CheckId, CheckResult, EvidenceGate, Reason, Verdict } from '../../../../src/engine/types';
import { formatDate, nameOf } from './format';

export const VERDICTS: Record<Verdict, { label: string; icon: string; meaning: string }> = {
  PASS: { label: 'Pass', icon: '✓', meaning: 'The evidence shows the control was met.' },
  FAIL: { label: 'Fail', icon: '✕', meaning: 'The evidence shows the control was not met.' },
  DRIFT: { label: 'Drift', icon: '!', meaning: 'The control was met, but something changed afterwards.' },
  UNVERIFIED: { label: 'Unverified', icon: '?', meaning: 'Evidence is missing, so nothing is claimed.' }
};
