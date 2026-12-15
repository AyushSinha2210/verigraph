import type { Ps, Reason } from './types';

/** One implementer-to-approver pair with the number of changes it covers. */
export interface EdgeCount {
  implementerPs: Ps;
  approverPs: Ps;
  count: number;
}

export interface GraphOptions {
  /** Share of one person's changes that a single approver may sign off before it is flagged. */
  maxApproverShare: number;
  /** Below this many changes a share says nothing, so concentration is not tested. */
  minChangesForShare: number;
}

export interface RingFinding {
  reason: Extract<Reason, 'reciprocal_approvals' | 'approval_cycle' | 'approver_concentration'>;
  actors: Ps[];
  share?: number;
}

export interface GraphAnalysis {
  findings: RingFinding[];
  flagged: Map<string, RingFinding>;
}

export function edgeId(implementerPs: Ps, approverPs: Ps): string {
  return `${implementerPs}>${approverPs}`;
}

type Adjacency = Map<Ps, Map<Ps, number>>;
