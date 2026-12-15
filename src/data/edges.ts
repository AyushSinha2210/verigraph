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

/** The database does the grouping, so the ring search only sees one row per pair of people. */
export async function countEdges(
  db: Db,
  projectKey: string,
  isFixture: boolean,
  since: number
): Promise<EdgeCount[]> {
  const rows = await db.query<{ implementer_ps: string; approver_ps: string; n: number | string }>(
    `SELECT implementer_ps, approver_ps, COUNT(*) AS n
     FROM change_edges
     WHERE project_key = ? AND is_fixture = ? AND (approved_at IS NULL OR approved_at >= ?)
     GROUP BY implementer_ps, approver_ps
     ORDER BY implementer_ps, approver_ps`,
    [projectKey, isFixture ? 1 : 0, since]
  );
  return rows.map((row) => ({
    implementerPs: row.implementer_ps,
    approverPs: row.approver_ps,
    count: Number(row.n)
  }));
}

export async function issuesBetween(
  db: Db,
  projectKey: string,
  implementerPs: string,
  approverPs: string,
  isFixture: boolean
): Promise<string[]> {
  const rows = await db.query<{ issue_key: string }>(
    `SELECT issue_key FROM change_edges
     WHERE project_key = ? AND implementer_ps = ? AND approver_ps = ? AND is_fixture = ?
     ORDER BY issue_key`,
    [projectKey, implementerPs, approverPs, isFixture ? 1 : 0]
  );
  return rows.map((row) => row.issue_key);
}

/** Real approved changes, newest first, so a partial refresh covers the most useful ones. */
export async function listApprovedIssues(
  db: Db,
  projectKey: string,
  offset: number,
  limit: number
): Promise<string[]> {
  const rows = await db.query<{ issue_key: string }>(
    `SELECT issue_key FROM change_edges
     WHERE project_key = ? AND is_fixture = 0
     ORDER BY approved_at DESC, issue_key
     LIMIT ${Math.trunc(limit)} OFFSET ${Math.trunc(offset)}`,
    [projectKey]
  );
  return rows.map((row) => row.issue_key);
}
