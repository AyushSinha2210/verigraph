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

async function fetchHistories(jira: Jira, issueIds: string[]): Promise<Map<string, RawHistory[]>> {
  const byIssue = new Map<string, RawHistory[]>();
  let nextPageToken: string | undefined;
  do {
    const page = await jira.request<{
      issueChangeLogs: { issueId: string; changeHistories: RawHistory[] }[];
      nextPageToken?: string;
    }>('POST', '/rest/api/3/changelog/bulkfetch', {
      issueIdsOrKeys: issueIds,
      fieldIds: HISTORY_FIELDS,
      maxResults: 1000,
      ...(nextPageToken ? { nextPageToken } : {})
    });
    for (const log of page.issueChangeLogs) {
      byIssue.set(log.issueId, [...(byIssue.get(log.issueId) ?? []), ...log.changeHistories]);
    }
    nextPageToken = page.nextPageToken;
  } while (nextPageToken);
  return byIssue;
}
