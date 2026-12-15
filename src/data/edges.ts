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

/** Keeps one row per change with a human approval and drops rows whose approval no longer stands. */
export async function saveEdges(db: Db, projectKey: string, items: readonly EdgeEvidence[]): Promise<void> {
  const rows = items.flatMap(({ evidence, pullRequestIds, deploymentIds }) => {
    const implementer = implementerOf(evidence);
    if (!evidence.approval || !implementer) return [];
    return [
      [
        projectKey,
        evidence.issueKey,
        implementer,
        evidence.approval.approverPs,
        evidence.approval.at,
        evidence.approval.source,
        JSON.stringify(pullRequestIds),
        JSON.stringify(deploymentIds),
        evidence.isFixture ? 1 : 0
      ]
    ];
  });
  const kept = new Set(rows.map((row) => row[1]));
  const stale = items.map((item) => item.evidence.issueKey).filter((key) => !kept.has(key));
  await queryIn(db, 'DELETE FROM change_edges WHERE project_key = ? AND issue_key IN (?*)', [projectKey], stale);
  await replaceRows(db, 'change_edges', COLUMNS, rows);
}
