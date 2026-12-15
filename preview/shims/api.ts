import { JiraError } from '../../src/jira/client';
import { jira } from '../world';

/** Answers like Forge's fetch, so the production client's parsing and error handling run as well. */
async function requestJira(path: string, init: { method: never; body?: string }) {
  const reply = (status: number, body: unknown) => ({
    ok: status < 400,
    status,
    headers: new Headers(),
    text: async () => (body === undefined ? '' : JSON.stringify(body))
  });
  jira.clock = Date.now();
  try {
    return reply(200, await jira.request(init.method, path, init.body ? JSON.parse(init.body) : undefined));
  } catch (error) {
    if (error instanceof JiraError) return reply(error.status, { errorMessages: [error.message] });
    throw error;
  }
}

/** Puts every real person on one of two teams, and answers every other graph query with an empty list. */
async function requestTeamworkGraph(query: string, variables: { id?: string }) {
  const field = /^\s{2}(\w+)\(/m.exec(query)?.[1];
  const team = /Nora|Tomas/.test(variables.id ?? '') ? 'team-core' : 'team-ops';
  const edges = field === 'atlassianUserInTeams' ? [{ node: { id: team } }] : [];
  const data = field ? { [field]: { edges, pageInfo: { hasNextPage: false } } } : { echo: 'verigraph' };
  return { status: 200, json: async () => ({ data }) };
}

const client = { requestJira, requestTeamworkGraph };

export default { asApp: () => client, asUser: () => client };
export const assumeTrustedRoute = (path: string) => path;
export const privacy = { reportPersonalData: async () => [] };
