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

function findApproval(
  issue: RawIssue,
  histories: readonly RawHistory[],
  options: ExtractOptions,
  isDone: boolean
): ApprovalFinding {
  const approved = new Set(options.approvedStatusNames.map(normalise));
  const moves = statusMoves(histories);
  // The most recent approval is the one in force, even when an app made it.
  const last = moves.findLast((move) => approved.has(move.to));
  if (last) {
    const history = histories[last.index]!;
    const none = { approval: null, index: last.index };
    const kind = actorKind(history.author);
    if (isWithdrawn(moves, last, normalise(issue.fields.status?.name ?? ''), isDone)) {
      return { ...none, problem: 'approval_withdrawn' };
    }
    if (kind !== 'human') {
      return { ...none, problem: kind === 'non_human' ? 'non_human_actor' : 'unknown_actor_type' };
    }
    return {
      approval: {
        approverPs: options.pseudonym(history.author!.accountId),
        at: toEpoch(history.created),
        source: options.isFixture ? 'fixture' : 'changelog'
      },
      problem: null,
      index: last.index
    };
  }

  const picked = approverFromField(issue, options.approverFieldId);
  const index = histories.length;
  if (!picked) return { approval: null, problem: null, index };
  if (actorKind(picked) !== 'human') return { approval: null, problem: 'non_human_actor', index };
  return {
    approval: { approverPs: options.pseudonym(picked.accountId), at: null, source: 'field' },
    problem: null,
    index
  };
}

/** Turns one issue and its changelog into pseudonymised evidence. Comments are never read. */
export function extractEvidence(
  issue: RawIssue,
  rawHistories: readonly RawHistory[],
  options: ExtractOptions
): Evidence {
  const { fields } = issue;
  const histories = sortHistories(rawHistories);
  const isDone = fields.status?.statusCategory?.key === 'done';
  const { approval, problem, index } = findApproval(issue, histories, options, isDone);
  const timeline = assigneeTimeline(histories, fields.assignee?.accountId ?? null, index);
  const ps = (accountId: string | null | undefined) => (accountId ? options.pseudonym(accountId) : null);

  return {
    issueId: issue.id,
    issueKey: issue.key,
    issueType: fields.issuetype?.name ?? '',
    updatedAt: toEpoch(fields.updated),
    isDone,
    implementerPs: ps(fields.assignee?.accountId),
    implementerAtApprovalPs: ps(timeline.atApproval),
    priorAssigneePs: timeline.previous.map(options.pseudonym),
    approval,
    approvalProblem: problem,
    gates: {
      description: hasText(fields.description),
      attachment: (fields.attachment?.length ?? 0) > 0,
      linked_issue: (fields.issuelinks?.length ?? 0) > 0,
      fix_version: (fields.fixVersions?.length ?? 0) > 0
    },
    isFixture: options.isFixture
  };
}
