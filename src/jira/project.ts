import type { Jira } from './client';

export interface ProjectInfo {
  id: string;
  key: string;
  isTeamManaged: boolean;
}

export async function fetchProject(jira: Jira, projectKey: string): Promise<ProjectInfo> {
  const project = await jira.request<{ id: string; key: string; simplified?: boolean }>(
    'GET',
    `/rest/api/3/project/${encodeURIComponent(projectKey)}`
  );
  return { id: project.id, key: project.key, isTeamManaged: project.simplified === true };
}

export interface ProjectStatus {
  name: string;
  category: string;
}

export async function fetchStatuses(jira: Jira, projectKey: string): Promise<ProjectStatus[]> {
  const types = await jira.request<
    { subtask: boolean; statuses: { name: string; statusCategory?: { key: string } }[] }[]
  >('GET', `/rest/api/3/project/${encodeURIComponent(projectKey)}/statuses`);
  const byName = new Map<string, string>();
  for (const type of types) {
    for (const status of type.statuses) byName.set(status.name, status.statusCategory?.key ?? '');
  }
  return [...byName].map(([name, category]) => ({ name, category }));
}

/**
 * Default projects have no "Approved" status, and there the move to Done is the sign-off.
 * The choice is shown on the first screen and can be changed at any time.
 */
export function detectApprovedStatuses(statuses: readonly ProjectStatus[]): string[] {
  const named = statuses.filter((status) => /\bapproved\b/i.test(status.name) && !/not|un-?approved/i.test(status.name));
  const chosen = named.length > 0 ? named : statuses.filter((status) => status.category === 'done');
  return chosen.map((status) => status.name);
}

/** Picks an ordinary issue type for the issues VeriGraph creates, preferring Task. */
export async function defaultIssueType(jira: Jira, projectKey: string): Promise<string> {
  const meta = await jira.request<{
    issueTypes: { id: string; name: string; subtask: boolean; hierarchyLevel?: number }[];
  }>('GET', `/rest/api/3/issue/createmeta/${encodeURIComponent(projectKey)}/issuetypes?maxResults=200`);
  const usable = meta.issueTypes.filter((type) => !type.subtask && (type.hierarchyLevel ?? 0) === 0);
  const type = usable.find((candidate) => candidate.name === 'Task') ?? usable[0];
  if (!type) throw new Error('This project has no issue type VeriGraph can create');
  return type.id;
}

/** Jira's rich text format for a list of plain paragraphs. */
export function toAdf(...paragraphs: string[]) {
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
  };
}
