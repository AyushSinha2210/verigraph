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
