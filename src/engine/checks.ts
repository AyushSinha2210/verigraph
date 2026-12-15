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
