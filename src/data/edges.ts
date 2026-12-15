import type { EdgeCount } from '../engine/approvalGraph';
import { implementerOf } from '../engine/checks';
import type { Evidence } from '../engine/types';
import { type Db, queryIn, replaceRows } from './db';

export interface EdgeEvidence {
  evidence: Evidence;
  pullRequestIds: string[];
  deploymentIds: string[];
}

const COLUMNS = [
  'project_key',
  'issue_key',
  'implementer_ps',
  'approver_ps',
  'approved_at',
  'source',
  'pr_ids_json',
  'deploy_ids_json',
  'is_fixture'
];
