import type { ActorRow } from '../data/actors';
import { DEMO_PEOPLE } from '../packs/demo';
import type { Jira } from './client';

/** Names are looked up when a page is shown and never stored, so there is no profile data to go stale. */
export async function resolveNames(jira: Jira, actors: readonly ActorRow[]): Promise<Record<string, string>> {
  const names: Record<string, string> = {};
  const real: ActorRow[] = [];
  for (const actor of actors) {
    if (actor.isDemo) names[actor.pseudonym] = DEMO_PEOPLE[actor.accountId] ?? 'Demo automation';
    else real.push(actor);
  }
  for (let i = 0; i < real.length; i += 50) {
    const chunk = real.slice(i, i + 50);
    const query = chunk.map((actor) => `accountId=${encodeURIComponent(actor.accountId)}`).join('&');
    const page = await jira.request<{ values: { accountId: string; displayName: string }[] }>(
      'GET',
      `/rest/api/3/user/bulk?maxResults=50&${query}`
    );
    const byAccount = new Map(page.values.map((user) => [user.accountId, user.displayName]));
    for (const actor of chunk) {
      const name = byAccount.get(actor.accountId);
      if (name) names[actor.pseudonym] = name;
    }
  }
  return names;
}
