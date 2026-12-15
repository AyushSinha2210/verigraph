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

/** Collects the pseudonyms a result mentions, so the panel can show names next to its reasons. */
function peopleIn(evaluations: readonly Evaluation[]): string[] {
  return evaluations
    .flatMap((evaluation) => evaluation.checks)
    .flatMap((check) => Object.values(check.detail ?? {}).flat())
    .filter((value): value is string => typeof value === 'string' && value.startsWith('p_'));
}
