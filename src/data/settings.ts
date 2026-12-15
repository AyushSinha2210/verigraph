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

/** Returns null when nobody has set VeriGraph up in this project. Such projects are ignored. */
export async function getSettings(db: Db, projectKey: string): Promise<ProjectSettings | null> {
  const rows = await db.query<{ settings_json: string }>(
    'SELECT settings_json FROM project_settings WHERE project_key = ?',
    [projectKey]
  );
  return rows[0] ? { ...DEFAULT_SETTINGS, ...JSON.parse(rows[0].settings_json) } : null;
}

export function saveSettings(db: Db, projectKey: string, settings: ProjectSettings, now: number): Promise<void> {
  return replaceRows(
    db,
    'project_settings',
    ['project_key', 'settings_json', 'updated_at'],
    [[projectKey, JSON.stringify(settings), now]]
  );
}
