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
