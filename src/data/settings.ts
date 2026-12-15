import type { GraphOptions } from '../engine/approvalGraph';
import { type Db, replaceRows } from './db';

export interface ProjectSettings extends GraphOptions {
  approvedStatusNames: string[];
  approverFieldId: string | null;
  /** Only changes updated inside this window are scanned and count towards approval patterns. */
  windowDays: number;
  tamperDemoEnabled: boolean;
}

export const DEFAULT_SETTINGS: ProjectSettings = {
  approvedStatusNames: ['Approved'],
  approverFieldId: null,
  windowDays: 90,
  maxApproverShare: 0.6,
  minChangesForShare: 4,
  tamperDemoEnabled: false
};
