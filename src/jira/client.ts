export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Minimal Jira surface. Production wraps @forge/api, tests pass an in-memory Jira. */
export interface Jira {
  request<T>(method: Method, path: string, body?: unknown): Promise<T>;
}

export class JiraError extends Error {
  readonly status: number;

  constructor(status: number, method: Method, path: string, detail: string) {
    // Query strings can hold account IDs, so they are kept out of messages and logs.
    super(`Jira ${method} ${path.split('?')[0]} failed with ${status}${detail ? `: ${detail}` : ''}`);
    this.name = 'JiraError';
    this.status = status;
  }
}

/** Project keys reach JQL and URLs, so anything unexpected is refused. */
export function assertProjectKey(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Z][A-Z0-9_]{1,63}$/.test(value)) throw new Error('Invalid project key');
  return value;
}

export function assertIssueKey(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Z][A-Z0-9_]{1,63}-\d+$/.test(value)) throw new Error('Invalid issue key');
  return value;
}

export function projectOf(issueKey: string): string {
  return issueKey.slice(0, issueKey.lastIndexOf('-'));
}
