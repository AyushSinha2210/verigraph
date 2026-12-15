import api, { assumeTrustedRoute } from '@forge/api';
import { type Jira, JiraError, type Method } from './client';

const MAX_ATTEMPTS = 4;

function retryDelay(response: { headers: { get(name: string): string | null } }, attempt: number): number {
  const seconds = Number(response.headers.get('Retry-After'));
  return seconds > 0 ? Math.min(seconds, 10) * 1000 : 400 * 2 ** attempt;
}

async function errorDetail(response: { text(): Promise<string> }): Promise<string> {
  try {
    const body = JSON.parse(await response.text()) as { errorMessages?: string[]; errors?: Record<string, string> };
    return [...(body.errorMessages ?? []), ...Object.values(body.errors ?? {})].join(' ').slice(0, 300);
  } catch {
    return '';
  }
}

function createJira(as: 'asApp' | 'asUser'): Jira {
  return {
    async request<T>(method: Method, path: string, body?: unknown): Promise<T> {
      const init: { method: Method; headers: Record<string, string>; body?: string } = {
        method,
        headers: { Accept: 'application/json' }
      };
      if (body !== undefined) {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      for (let attempt = 0; ; attempt++) {
        // Callers build paths from validated keys and encodeURIComponent, so the route is trusted here.
        const response = await api[as]().requestJira(assumeTrustedRoute(path), init);
        if (response.ok) {
          const text = await response.text();
          return (text ? JSON.parse(text) : undefined) as T;
        }
        const retryable = response.status === 429 || response.status === 503;
        if (!retryable || attempt === MAX_ATTEMPTS - 1) {
          throw new JiraError(response.status, method, path, await errorDetail(response));
        }
        await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
      }
    }
  };
}

export const jiraAsApp = createJira('asApp');
export const jiraAsUser = createJira('asUser');
