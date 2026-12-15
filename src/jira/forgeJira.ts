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
