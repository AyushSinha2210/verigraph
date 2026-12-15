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
