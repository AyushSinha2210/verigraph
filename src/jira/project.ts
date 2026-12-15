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
