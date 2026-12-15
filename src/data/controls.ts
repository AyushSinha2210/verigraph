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
