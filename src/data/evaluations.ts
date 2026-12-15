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
