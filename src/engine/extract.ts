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

/** Rebuilds who was assigned just before the approval by undoing every later change. */
function assigneeTimeline(
  histories: readonly RawHistory[],
  current: string | null,
  approvalIndex: number
): AssigneeTimeline {
  let atApproval = current;
  const previous = new Set<string>();
  for (let i = histories.length - 1; i >= 0; i--) {
    for (const item of histories[i]!.items) {
      if (item.field !== 'assignee') continue;
      if (i >= approvalIndex) atApproval = item.from ?? null;
      if (item.from) previous.add(item.from);
    }
  }
  if (current) previous.delete(current);
  return { atApproval, previous: [...previous] };
}

/** Moving back to a status the issue had already left before approval cancels that approval. */
function isWithdrawn(moves: readonly StatusMove[], approval: StatusMove, current: string, isDone: boolean): boolean {
  if (isDone || current === approval.to) return false;
  return moves.some((move) => move.index <= approval.index && move.from === current);
}

function approverFromField(issue: RawIssue, fieldId: string | null): RawUser | null {
  if (!fieldId) return null;
  const value = issue.fields[fieldId];
  const first = Array.isArray(value) ? value[0] : value;
  return first && typeof first === 'object' && 'accountId' in first ? (first as RawUser) : null;
}

/** Empty Atlassian documents are still objects, so look for actual text. */
function hasText(description: unknown): boolean {
  if (typeof description === 'string') return description.trim() !== '';
  if (!description || typeof description !== 'object') return false;
  const node = description as { text?: unknown; content?: unknown[] };
  if (typeof node.text === 'string' && node.text.trim() !== '') return true;
  return Array.isArray(node.content) && node.content.some(hasText);
}

interface ApprovalFinding {
  approval: Approval | null;
  problem: Evidence['approvalProblem'];
  index: number;
}
