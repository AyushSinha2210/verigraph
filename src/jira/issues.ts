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

/** Fills in account types the changelog left out. Without one an approver cannot be shown to be human. */
async function resolveAccountTypes(jira: Jira, histories: Iterable<RawHistory>): Promise<void> {
  const unresolved = new Map<string, RawUser[]>();
  for (const { author } of histories) {
    if (!author?.accountId || author.accountType) continue;
    unresolved.set(author.accountId, [...(unresolved.get(author.accountId) ?? []), author]);
  }
  const ids = [...unresolved.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    const query = ids
      .slice(i, i + 50)
      .map((id) => `accountId=${encodeURIComponent(id)}`)
      .join('&');
    const page = await jira.request<{ values: RawUser[] }>('GET', `/rest/api/3/user/bulk?maxResults=50&${query}`);
    for (const user of page.values) {
      for (const author of unresolved.get(user.accountId) ?? []) author.accountType = user.accountType;
    }
  }
}

async function attachHistories(jira: Jira, issues: IssueBundle['issue'][]): Promise<IssueBundle[]> {
  if (issues.length === 0) return [];
  const histories = await fetchHistories(
    jira,
    issues.map((issue) => issue.id)
  );
  await resolveAccountTypes(jira, [...histories.values()].flat());
  return issues.map((issue) => ({ issue, histories: histories.get(issue.id) ?? [] }));
}

/** Reads named issues directly, so the result reflects a transition made a moment ago. */
export async function fetchIssues(
  jira: Jira,
  issueKeys: readonly string[],
  approverFieldId: string | null
): Promise<IssueBundle[]> {
  const bundles: IssueBundle[] = [];
  for (let i = 0; i < issueKeys.length; i += PAGE) {
    const { issues } = await jira.request<{ issues: IssueBundle['issue'][] }>('POST', '/rest/api/3/issue/bulkfetch', {
      issueIdsOrKeys: issueKeys.slice(i, i + PAGE),
      fields: fieldList(approverFieldId),
      properties: [GATE_PROPERTY]
    });
    bundles.push(...(await attachHistories(jira, issues)));
  }
  return bundles;
}

/** Streams every issue changed inside the window, one page at a time, to keep memory flat. */
export async function* scanIssues(
  jira: Jira,
  projectKey: string,
  windowDays: number,
  approverFieldId: string | null
): AsyncGenerator<IssueBundle[]> {
  let nextPageToken: string | undefined;
  do {
    const page = await jira.request<{ issues: IssueBundle['issue'][]; nextPageToken?: string }>(
      'POST',
      '/rest/api/3/search/jql',
      {
        jql: `project = "${projectKey}" AND updated >= -${windowDays}d ORDER BY key ASC`,
        fields: fieldList(approverFieldId),
        properties: [GATE_PROPERTY],
        maxResults: PAGE,
        ...(nextPageToken ? { nextPageToken } : {})
      }
    );
    yield await attachHistories(jira, page.issues);
    nextPageToken = page.nextPageToken;
  } while (nextPageToken);
}

export function writeGate(jira: Jira, issueId: string, gate: GateValue): Promise<void> {
  return jira.request('PUT', `/rest/api/3/issue/${encodeURIComponent(issueId)}/properties/${GATE_PROPERTY}`, gate);
}

/** Resolves a key to IDs. Jira returns the current key when an issue has moved. */
export async function issueIdentity(
  jira: Jira,
  issueKey: string
): Promise<{ id: string; projectId: string; issueKey: string }> {
  const issue = await jira.request<{ id: string; key: string; fields: { project: { id: string } } }>(
    'GET',
    `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=project`
  );
  return { id: issue.id, projectId: issue.fields.project.id, issueKey: issue.key };
}
