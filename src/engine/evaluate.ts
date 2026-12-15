import { CHECKS, type CheckInput } from './checks';
import type { Evaluation, Reason, Verdict } from './types';

/** Worst first: one failure decides the control, and an unknown never hides behind a pass. */
const SEVERITY: Verdict[] = ['FAIL', 'DRIFT', 'UNVERIFIED', 'PASS'];

export function worstVerdict(verdicts: readonly Verdict[]): Verdict {
  return SEVERITY.find((verdict) => verdicts.includes(verdict)) ?? 'UNVERIFIED';
}

export function evaluateControl(input: CheckInput): Evaluation {
  const checks = input.control.checks.map((id) => ({ id, ...CHECKS[id](input) }));
  return {
    controlCode: input.control.code,
    result: worstVerdict(checks.map((check) => check.verdict)),
    checks
  };
}

export function reasonsOf(evaluation: Evaluation): Reason[] {
  return [...new Set(evaluation.checks.flatMap((check) => (check.reason ? [check.reason] : [])))];
}
