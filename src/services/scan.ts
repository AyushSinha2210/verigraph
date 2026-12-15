import type { Db } from '../data/db';
import { currentProjectIssues, forgetIssues } from '../data/evaluations';
import { getMeta, setMeta } from '../data/meta';
import { type ProjectSettings, getSettings } from '../data/settings';
import { type IssueBundle, fetchIssues, scanIssues } from '../jira/issues';
import { getLedger } from '../jira/ledger';
import type { Ctx } from './context';
import { type BatchResult, evaluateBatch } from './evaluate';

export interface JobState {
  kind: 'seed' | 'scan' | 'unseed';
  state: 'running' | 'done' | 'failed';
  at: number;
  message: string;
}
