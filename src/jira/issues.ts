import { GATE_PROPERTY, type GateValue } from '../engine/gate';
import type { RawHistory, RawIssue, RawUser } from '../engine/raw';
import type { Jira } from './client';

export interface IssueBundle {
  issue: RawIssue & { properties?: Record<string, unknown> };
  histories: RawHistory[];
}

const FIELDS = [
  'assignee',
  'issuetype',
  'status',
  'updated',
  'description',
  'attachment',
  'issuelinks',
  'fixVersions'
];

/** Only these changelog entries matter, and filtering on the server keeps responses small. */
const HISTORY_FIELDS = ['status', 'assignee'];

const PAGE = 100;

function fieldList(approverFieldId: string | null): string[] {
  return approverFieldId ? [...FIELDS, approverFieldId] : FIELDS;
}
