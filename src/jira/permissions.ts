import type { Jira } from './client';

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ForbiddenError';
  }
}

type Permission = 'BROWSE_PROJECTS' | 'ADMINISTER_PROJECTS';

/**
 * The app reads Jira with its own access, so it must check what the person asking may see.
 * The account ID always comes from Forge's context and never from the request payload.
 */
async function allowed(
  jira: Jira,
  accountId: string | undefined,
  permission: Permission,
  target: { projects: number[] } | { issues: number[] }
): Promise<boolean> {
  if (!accountId) return false;
  const result = await jira.request<{
    projectPermissions: { permission: string; projects?: number[]; issues?: number[] }[];
  }>('POST', '/rest/api/3/permissions/check', {
    accountId,
    projectPermissions: [{ permissions: [permission], ...target }]
  });
  const granted = result.projectPermissions.find((entry) => entry.permission === permission);
  const [wanted, got] =
    'projects' in target ? [target.projects, granted?.projects] : [target.issues, granted?.issues];
  return wanted.every((id) => got?.map(Number).includes(id));
}

export function canBrowseProject(jira: Jira, accountId: string | undefined, projectId: string): Promise<boolean> {
  return allowed(jira, accountId, 'BROWSE_PROJECTS', { projects: [Number(projectId)] });
}

export function canAdminister(jira: Jira, accountId: string | undefined, projectId: string): Promise<boolean> {
  return allowed(jira, accountId, 'ADMINISTER_PROJECTS', { projects: [Number(projectId)] });
}

/** Checked per issue because issue security can hide single issues in a visible project. */
export function canBrowseIssue(jira: Jira, accountId: string | undefined, issueId: string): Promise<boolean> {
  return allowed(jira, accountId, 'BROWSE_PROJECTS', { issues: [Number(issueId)] });
}
