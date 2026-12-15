import type { CheckId, CheckResult, Reason, Verdict } from '../engine/types';
import { type Db, queryIn, replaceRows } from './db';

/** The exact record that is hashed into the Merkle tree. People appear only as pseudonyms. */
export interface Leaf {
  projectKey: string;
  issueKey: string;
  controlCode: string;
  result: Verdict;
  checks: CheckResult[];
  implementer: string | null;
  approver: string | null;
  inputsHash: string;
  engineVersion: string;
  isFixture: boolean;
  evaluatedAt: number;
}

export interface EvaluationWrite {
  leaf: Leaf;
  leafHash: string;
  leafJson: string;
  isDone: boolean;
}

/** Only codes, no names or keys, so identical outcomes collapse when the coverage query groups them. */
export type CompactCheck = [CheckId, Verdict, Reason | ''];

/** Maps `issue|control` to the hash of the inputs behind the stored result. */
export async function loadInputHashes(
  db: Db,
  projectKey: string,
  issueKeys: readonly string[]
): Promise<Map<string, string>> {
  const rows = await queryIn<{ issue_key: string; control_code: string; inputs_hash: string }>(
    db,
    'SELECT issue_key, control_code, inputs_hash FROM evaluations WHERE project_key = ? AND issue_key IN (?*)',
    [projectKey],
    issueKeys
  );
  return new Map(rows.map((row) => [`${row.issue_key}|${row.control_code}`, row.inputs_hash]));
}

const COLUMNS = [
  'project_key',
  'issue_key',
  'control_code',
  'result',
  'checks_json',
  'inputs_hash',
  'leaf_hash',
  'engine_version',
  'is_fixture',
  'is_done',
  'evaluated_at'
];

/** Leaves are written first: a crash in between leaves an unused leaf, never a dangling reference. */
export async function saveEvaluations(db: Db, writes: readonly EvaluationWrite[]): Promise<void> {
  await replaceRows(
    db,
    'leaves',
    ['leaf_hash', 'leaf_json'],
    writes.map((write) => [write.leafHash, write.leafJson])
  );
  await replaceRows(
    db,
    'evaluations',
    COLUMNS,
    writes.map(({ leaf, leafHash, isDone }) => [
      leaf.projectKey,
      leaf.issueKey,
      leaf.controlCode,
      leaf.result,
      JSON.stringify(leaf.checks.map((check): CompactCheck => [check.id, check.verdict, check.reason ?? ''])),
      leaf.inputsHash,
      leafHash,
      leaf.engineVersion,
      leaf.isFixture ? 1 : 0,
      isDone ? 1 : 0,
      leaf.evaluatedAt
    ])
  );
}

/** Drops results for controls that were switched off or no longer apply to an issue's type. */
export async function deleteResults(
  db: Db,
  projectKey: string,
  controlCode: string,
  issueKeys: readonly string[]
): Promise<void> {
  await queryIn(
    db,
    'DELETE FROM evaluations WHERE project_key = ? AND control_code = ? AND issue_key IN (?*)',
    [projectKey, controlCode],
    issueKeys
  );
}

/** Removes everything derived from an issue. Earlier snapshots keep their leaves on purpose. */
export async function forgetIssues(db: Db, projectKey: string, issueKeys: readonly string[]): Promise<void> {
  for (const table of ['evaluations', 'change_edges']) {
    await queryIn(db, `DELETE FROM ${table} WHERE project_key = ? AND issue_key IN (?*)`, [projectKey], issueKeys);
  }
}

export interface StoredLeaf {
  leaf: Leaf;
  leafHash: string;
}

export async function loadIssueLeaves(db: Db, projectKey: string, issueKey: string): Promise<StoredLeaf[]> {
  const rows = await db.query<{ leaf_hash: string; leaf_json: string }>(
    `SELECT l.leaf_hash, l.leaf_json FROM evaluations e
     JOIN leaves l ON l.leaf_hash = e.leaf_hash
     WHERE e.project_key = ? AND e.issue_key = ?
     ORDER BY e.control_code`,
    [projectKey, issueKey]
  );
  return rows.map((row) => ({ leafHash: row.leaf_hash, leaf: JSON.parse(row.leaf_json) as Leaf }));
}

/** Loads leaf records by hash, for verification and export. */
export async function loadLeaves(db: Db, hashes: readonly string[]): Promise<Map<string, string>> {
  const rows = await queryIn<{ leaf_hash: string; leaf_json: string }>(
    db,
    'SELECT leaf_hash, leaf_json FROM leaves WHERE leaf_hash IN (?*)',
    [],
    [...new Set(hashes)]
  );
  return new Map(rows.map((row) => [row.leaf_hash, row.leaf_json]));
}

export interface OutcomeGroup {
  controlCode: string;
  result: Verdict;
  isFixture: boolean;
  checks: CompactCheck[];
  count: number;
}

/**
 * One small result set feeds the score, the control matrix and the coverage panel.
 * Open changes that are still waiting for approval are not findings yet, so they are left out.
 */
export async function groupOutcomes(db: Db, projectKey: string): Promise<OutcomeGroup[]> {
  const rows = await db.query<{
    control_code: string;
    result: Verdict;
    is_fixture: number;
    checks_json: string;
    n: number | string;
  }>(
    `SELECT e.control_code, e.result, e.is_fixture, e.checks_json, COUNT(*) AS n
     FROM evaluations e
     LEFT JOIN change_edges c ON c.project_key = e.project_key AND c.issue_key = e.issue_key
     WHERE e.project_key = ? AND (e.is_done = 1 OR e.is_fixture = 1 OR c.issue_key IS NOT NULL)
     GROUP BY e.control_code, e.result, e.is_fixture, e.checks_json`,
    [projectKey]
  );
  return rows.map((row) => ({
    controlCode: row.control_code,
    result: row.result,
    isFixture: Number(row.is_fixture) === 1,
    checks: JSON.parse(row.checks_json) as CompactCheck[],
    count: Number(row.n)
  }));
}

export interface FailingIssue {
  issueKey: string;
  controlCode: string;
  result: Verdict;
  isFixture: boolean;
  reasons: Reason[];
}

export async function listFailing(db: Db, projectKey: string, limit: number): Promise<FailingIssue[]> {
  const rows = await db.query<{
    issue_key: string;
    control_code: string;
    result: Verdict;
    is_fixture: number;
    checks_json: string;
  }>(
    `SELECT issue_key, control_code, result, is_fixture, checks_json FROM evaluations
     WHERE project_key = ? AND result IN ('FAIL', 'DRIFT')
     ORDER BY is_fixture, issue_key, control_code
     LIMIT ${Math.trunc(limit)}`,
    [projectKey]
  );
  return rows.map((row) => ({
    issueKey: row.issue_key,
    controlCode: row.control_code,
    result: row.result,
    isFixture: Number(row.is_fixture) === 1,
    reasons: (JSON.parse(row.checks_json) as CompactCheck[]).flatMap(([, , reason]) => (reason ? [reason] : []))
  }));
}

export async function currentProjectIssues(db: Db, projectKey: string): Promise<string[]> {
  const rows = await db.query<{ issue_key: string }>(
    'SELECT DISTINCT issue_key FROM evaluations WHERE project_key = ?',
    [projectKey]
  );
  return rows.map((row) => row.issue_key);
}
