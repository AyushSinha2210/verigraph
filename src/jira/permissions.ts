import type { Jira } from './client';

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/**
 * The app reads Jira with its own access, so it must check what the person asking may see.
 * The question is sent as that person, about themselves: Jira lets only admins ask about others,
 * and no account ID has to be trusted.
 */
async function canBrowse(
  jiraAsUser: Jira,
  target: { projects: number[] } | { issues: number[] }
): Promise<boolean> {
  const result = await jiraAsUser.request<{
    projectPermissions: { permission: string; projects?: number[]; issues?: number[] }[];
  }>('POST', '/rest/api/3/permissions/check', {
    projectPermissions: [{ permissions: ['BROWSE_PROJECTS'], ...target }]
  });
  const granted = result.projectPermissions.find((entry) => entry.permission === 'BROWSE_PROJECTS');
  const [wanted, got] =
    'projects' in target ? [target.projects, granted?.projects] : [target.issues, granted?.issues];
  return wanted.every((id) => got?.map(Number).includes(id));
}

export function canBrowseProject(jiraAsUser: Jira, projectId: string): Promise<boolean> {
  return canBrowse(jiraAsUser, { projects: [Number(projectId)] });
}

/** Jira admins count too. They can configure every project, even without a role in it. */
export async function canAdminister(jiraAsUser: Jira, projectId: string): Promise<boolean> {
  const result = await jiraAsUser.request<{
    globalPermissions?: string[];
    projectPermissions: { permission: string; projects?: number[] }[];
  }>('POST', '/rest/api/3/permissions/check', {
    globalPermissions: ['ADMINISTER'],
    projectPermissions: [{ permissions: ['ADMINISTER_PROJECTS'], projects: [Number(projectId)] }]
  });
  const project = result.projectPermissions.find((entry) => entry.permission === 'ADMINISTER_PROJECTS');
  return Boolean(
    result.globalPermissions?.includes('ADMINISTER') || project?.projects?.map(Number).includes(Number(projectId))
  );
}

/** Checked per issue because issue security can hide single issues in a visible project. */
export function canBrowseIssue(jiraAsUser: Jira, issueId: string): Promise<boolean> {
  return canBrowse(jiraAsUser, { issues: [Number(issueId)] });
}
