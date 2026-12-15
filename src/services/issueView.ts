import { findActors } from '../data/actors';
import { listSeeded } from '../data/fixtures';
import type { ProjectSettings } from '../data/settings';
import type { GateValue } from '../engine/gate';
import type { Evaluation } from '../engine/types';
import { getLedger } from '../jira/ledger';
import { resolveNames } from '../jira/users';
import { type Ctx, UserError } from './context';
import type { EvaluatedIssue } from './evaluate';
import { evaluateKeys } from './scan';

export interface IssueView {
  issueKey: string;
  isFixture: boolean;
  isLiveTicket: boolean;
  gate: GateValue;
  evaluations: Evaluation[];
  names: Record<string, string>;
}
