import { resolverHandler } from '../src/handlers/resolver';
import { onIssueEvent } from '../src/handlers/triggers';
import { PROJECT, person } from '../tests/support';
import { ACCOUNT, jira } from './world';

interface PreviewRequest {
  name: string;
  payload?: unknown;
  issue: string | null;
}

/** `preview:move` stands in for a person dragging a card, because the preview has no Jira board. */
async function moveIssue({ issue, payload }: PreviewRequest): Promise<{ ok: true }> {
  jira.clock = Date.now();
  jira.move(issue!, String(payload), person(ACCOUNT.slice(4)));
  await onIssueEvent(
    { eventType: 'avi:jira:updated:issue', issue: { id: jira.find(issue!).id, key: issue! } },
    { installContext: 'preview' }
  );
  return { ok: true };
}

export async function handle(request: PreviewRequest): Promise<unknown> {
  if (request.name === 'preview:move') return moveIssue(request);
  const issue = request.issue ? { id: jira.find(request.issue).id, key: request.issue } : undefined;
  const event = {
    call: { functionKey: request.name, payload: request.payload },
    context: { accountId: ACCOUNT, cloudId: 'preview', extension: { project: { id: '10', key: PROJECT }, issue } }
  };
  const run = resolverHandler as unknown as (event: unknown, context: unknown) => Promise<unknown>;
  return run(event, { principal: { accountId: ACCOUNT }, installContext: 'preview' });
}
