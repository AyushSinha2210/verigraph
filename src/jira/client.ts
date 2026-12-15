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
