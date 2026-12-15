import type { Control } from '../engine/types';
import { CONTROLS } from '../packs/frameworks';
import { type Db, replaceRows } from './db';

export interface ControlScope {
  controlCode: string;
  isEnabled: boolean;
  /** Empty means every issue type. */
  issueTypes: string[];
  policyPageAri: string | null;
  policyReviewedAt: number | null;
}
