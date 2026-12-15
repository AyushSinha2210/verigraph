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
