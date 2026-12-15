import { compareHistoryIds } from '../core/anchor';
import { type RawHistory, type RawIssue, type RawUser, toEpoch, toLabel } from './raw';
import type { Approval, Evidence, Ps } from './types';

export interface ExtractOptions {
  approvedStatusNames: readonly string[];
  approverFieldId: string | null;
  isFixture: boolean;
  pseudonym: (accountId: string) => Ps;
}

type ActorKind = 'human' | 'non_human' | 'unknown';

/** Only people count. Apps and automation rules act through accounts of type `app`. */
export function actorKind(user: RawUser | null | undefined): ActorKind {
  switch (user?.accountType) {
    case 'atlassian':
    case 'customer':
      return 'human';
    case 'app':
      return 'non_human';
    default:
      return 'unknown';
  }
}

export function sortHistories(histories: readonly RawHistory[]): RawHistory[] {
  return [...histories].sort(
    (a, b) => toEpoch(a.created) - toEpoch(b.created) || compareHistoryIds(a.id, b.id)
  );
}

function normalise(status: string): string {
  return status.trim().toLowerCase();
}

interface StatusMove {
  index: number;
  from: string;
  to: string;
}

function statusMoves(histories: readonly RawHistory[]): StatusMove[] {
  return histories.flatMap((history, index) =>
    history.items
      .filter((item) => item.field === 'status')
      .map((item) => ({ index, from: normalise(item.fromString ?? ''), to: normalise(toLabel(item)) }))
  );
}

interface AssigneeTimeline {
  atApproval: string | null;
  previous: string[];
}
