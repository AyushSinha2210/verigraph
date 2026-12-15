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
