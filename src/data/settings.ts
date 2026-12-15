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

export async function listProjects(db: Db): Promise<string[]> {
  const rows = await db.query<{ project_key: string }>('SELECT project_key FROM project_settings ORDER BY project_key');
  return rows.map((row) => row.project_key);
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = value === null || value === undefined || value === '' ? NaN : Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

/** Settings arrive from the browser, so every field is checked before it is stored. */
export function mergeSettings(current: ProjectSettings, input: Partial<ProjectSettings>): ProjectSettings {
  const names = Array.isArray(input.approvedStatusNames)
    ? input.approvedStatusNames.filter((name) => typeof name === 'string' && name.trim() !== '')
    : [];
  const field = input.approverFieldId;
  const fieldIsValid = field === null || (typeof field === 'string' && /^customfield_\d+$/.test(field));
  return {
    approvedStatusNames: names.length > 0 ? names.slice(0, 10) : current.approvedStatusNames,
    approverFieldId: fieldIsValid ? field : current.approverFieldId,
    windowDays: Math.round(clamp(input.windowDays, 7, 365, current.windowDays)),
    maxApproverShare: clamp(input.maxApproverShare, 0.1, 1, current.maxApproverShare),
    minChangesForShare: Math.round(clamp(input.minChangesForShare, 2, 100, current.minChangesForShare)),
    tamperDemoEnabled:
      typeof input.tamperDemoEnabled === 'boolean' ? input.tamperDemoEnabled : current.tamperDemoEnabled
  };
}
