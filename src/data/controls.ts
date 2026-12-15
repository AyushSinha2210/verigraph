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

export interface ScopedControl {
  control: Control;
  scope: ControlScope;
}

export function seedControls(db: Db): Promise<void> {
  return replaceRows(
    db,
    'controls',
    ['code', 'framework', 'clause', 'definition_json'],
    CONTROLS.map((control) => [control.code, control.framework, control.clause, JSON.stringify(control)])
  );
}

interface ScopeRow {
  definition_json: string;
  code: string;
  is_enabled: number | null;
  issue_types_json: string | null;
  policy_page_ari: string | null;
  policy_reviewed_at: number | string | null;
}

/** A control without a scope row applies to the whole project. */
export async function loadControls(db: Db, projectKey: string): Promise<ScopedControl[]> {
  const rows = await db.query<ScopeRow>(
    `SELECT c.code, c.definition_json, s.is_enabled, s.issue_types_json, s.policy_page_ari, s.policy_reviewed_at
     FROM controls c
     LEFT JOIN control_scopes s ON s.control_code = c.code AND s.project_key = ?
     ORDER BY c.framework DESC, c.code`,
    [projectKey]
  );
  return rows.map((row) => ({
    control: JSON.parse(row.definition_json) as Control,
    scope: {
      controlCode: row.code,
      isEnabled: row.is_enabled === null || Number(row.is_enabled) === 1,
      issueTypes: row.issue_types_json ? JSON.parse(row.issue_types_json) : [],
      policyPageAri: row.policy_page_ari,
      policyReviewedAt: row.policy_reviewed_at === null ? null : Number(row.policy_reviewed_at)
    }
  }));
}

export function saveScope(db: Db, projectKey: string, scope: ControlScope): Promise<void> {
  return replaceRows(
    db,
    'control_scopes',
    ['project_key', 'control_code', 'is_enabled', 'issue_types_json', 'policy_page_ari', 'policy_reviewed_at'],
    [
      [
        projectKey,
        scope.controlCode,
        scope.isEnabled ? 1 : 0,
        JSON.stringify(scope.issueTypes),
        scope.policyPageAri,
        scope.policyReviewedAt
      ]
    ]
  );
}

/** Accepts a Confluence page link or an ARI and returns the ARI that Teamwork Graph expects. */
export function toPageAri(input: string, cloudId: string): string | null {
  const text = input.trim();
  if (/^ari:cloud:confluence:[\w-]+:page\/\d+$/.test(text)) return text;
  const pageId = /\/pages\/(?:edit-v2\/)?(\d+)/.exec(text)?.[1] ?? /[?&]pageId=(\d+)/.exec(text)?.[1];
  return pageId ? `ari:cloud:confluence:${cloudId}:page/${pageId}` : null;
}
