import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATIONS, SCHEMA_VERSION } from '../src/data/migrations';
import { saveScope } from '../src/data/controls';
import { evaluateKeys } from '../src/services/scan';
import { seedDemo } from '../src/services/seed';
import { PROJECT, type TestContext, createTestContext, person } from './support';

const state = vi.hoisted(() => ({ ctx: null as unknown, ready: true, pushed: [] as { body: unknown }[] }));

vi.mock('../src/handlers/runtime', () => ({
  createContext: async () => state.ctx,
  isReady: async () => state.ready
}));
vi.mock('../src/data/forgeDb', () => ({
  forgeDb: { query: (...args: [string, never[]]) => (state.ctx as TestContext).db.query(...args) }
}));
vi.mock('../src/jira/forgeJira', () => ({
  jiraAsUser: { request: (...args: [never, string]) => (state.ctx as TestContext).jira.request(...args) }
}));
vi.mock('../src/graph/forgeGraph', () => ({ graphAsUser: {} }));
vi.mock('@forge/api', () => ({ privacy: { reportPersonalData: async () => [] } }));
vi.mock('@forge/sql', () => ({ migrationRunner: {} }));
vi.mock('@forge/events', () => ({
  Queue: class {
    async push(events: { body: unknown }[]) {
      state.pushed.push(...events);
    }
  }
}));

const { gateCheck, getAuditReadiness, listFailingControls, drawAuditSample, evaluateIssueCompliance } = await import(
  '../src/handlers/actions'
);
const { onDaily, onIssueEvent } = await import('../src/handlers/triggers');
const { resolverHandler } = await import('../src/handlers/resolver');

let ctx: TestContext;
let allow: { browse: boolean; admin: boolean; jiraAdmin: boolean };

beforeEach(async () => {
  ctx = await createTestContext();
  allow = { browse: true, admin: true, jiraAdmin: false };
  state.ctx = ctx;
  state.ready = true;
  state.pushed.length = 0;
  const original = ctx.jira.request.bind(ctx.jira);
  ctx.jira.request = async <T>(method: never, path: string, body?: unknown): Promise<T> => {
    if (path.endsWith('/permissions/check')) {
      // Jira refuses questions about another account unless an admin asks them.
      expect(body).not.toHaveProperty('accountId');
      const { permissions, projects, issues } = (body as any).projectPermissions[0];
      const granted = permissions[0] === 'ADMINISTER_PROJECTS' ? allow.admin : allow.browse;
      const globalPermissions = allow.jiraAdmin ? ['ADMINISTER'] : [];
      return { globalPermissions, projectPermissions: granted ? [{ permission: permissions[0], projects, issues }] : [] } as T;
    }
    if (path === `/rest/api/3/project/${PROJECT}`) return { id: '10', key: PROJECT } as T;
    return original<T>(method, path, body);
  };
});

const caller = { principal: { accountId: 'acc-me' }, installContext: 'site' };

async function selfApprovedIssue(): Promise<{ id: string; key: string }> {
  const issue = ctx.jira.create({ assignee: person('ana') });
  ctx.jira.move(issue.key, 'Approved', person('ana'));
  await evaluateKeys(ctx, PROJECT, ctx.settings, [issue.key]);
  return { id: issue.id, key: issue.key };
}

describe('Rovo and MCP actions', () => {
  it('gate-check fails a self-approval with the reason', async () => {
    const { key } = await selfApprovedIssue();
    expect(await gateCheck({ issueKey: key }, caller)).toMatchObject({
      gate: 'FAIL',
      reason: 'the approver also did the work',
      isFixture: false
    });
  });

  it('cite the snapshot and stay under 200 KB', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    for (const run of [getAuditReadiness, listFailingControls]) {
      const response = await run({ projectKey: PROJECT }, caller);
      expect(response).toMatchObject({ snapshotSeq: 1, asOf: expect.any(String) });
      expect(JSON.stringify(response).length).toBeLessThan(200_000);
    }
  });

  it('refuse a person who cannot see the project or issue', async () => {
    const { key } = await selfApprovedIssue();
    allow.browse = false;
    const refused = { error: 'Not found, or you do not have access.' };
    expect(await evaluateIssueCompliance({ issueKey: key }, caller)).toEqual(refused);
    expect(await getAuditReadiness({ projectKey: PROJECT }, caller)).toEqual(refused);
    expect(await evaluateIssueCompliance({ issueKey: 'PAY-999' }, caller)).toEqual(refused);
  });

  it('refuse a call without an account', async () => {
    expect(await getAuditReadiness({ projectKey: PROJECT }, {})).toHaveProperty('error');
  });

  it('use the issue on screen when the model sends a bad key', async () => {
    const { key } = await selfApprovedIssue();
    const payload = { issueKey: 'the current one', context: { jira: { issueKey: key } } };
    expect(await gateCheck(payload, caller)).toMatchObject({ issueKey: key });
  });

  it('explain that no sample was drawn', async () => {
    expect(await drawAuditSample({ projectKey: PROJECT }, caller)).toEqual({
      error: expect.stringContaining('Sampling')
    });
  });
});

describe('triggers', () => {
  const event = (key: string, id: string, extra = {}) => ({
    eventType: 'avi:jira:updated:issue',
    issue: { id, key },
    ...extra
  });

  it('evaluate an updated issue', async () => {
    const issue = ctx.jira.create({ assignee: person('ana') });
    await onIssueEvent(event(issue.key, issue.id), {});
    expect(issue.properties).toHaveProperty(['verigraph.gate']);
  });

  it('ignore their own events, the ledger and other projects', async () => {
    const issue = ctx.jira.create();
    await ctx.db.query('REPLACE INTO app_meta (meta_key, meta_value) VALUES (?, ?)', [
      `ledger:${PROJECT}`,
      JSON.stringify({ issueId: issue.id, issueKey: issue.key })
    ]);
    await onIssueEvent(event(issue.key, issue.id), {});
    await onIssueEvent(event('PAY-5', '5', { selfGenerated: true }), {});
    await onIssueEvent(event('OTHER-1', '9'), {});
    expect(ctx.jira.calls).toEqual([]);
  });

  it('queue one anchored scan per project each day', async () => {
    await onDaily({}, {});
    expect(state.pushed.map((entry) => entry.body)).toEqual([{ type: 'scan', projectKey: PROJECT, anchor: true }]);
  });

  it('repair an unfinished installation', async () => {
    state.ready = false;
    await onDaily({}, {});
    expect(state.pushed.map((entry) => entry.body)).toEqual([{ type: 'migrate' }]);
  });
});

describe('resolver', () => {
  const call = (name: string, payload?: unknown, issue?: { id: string; key: string }) =>
    (resolverHandler as any)(
      {
        call: { functionKey: name, payload },
        context: { accountId: 'acc-me', cloudId: 'cloud', extension: { project: { id: '10', key: PROJECT }, issue } }
      },
      { principal: { accountId: 'acc-me' }, installContext: 'site' }
    );

  it('lets people who can browse read the overview', async () => {
    allow.admin = false;
    expect(await call('overview')).toMatchObject({ ok: true });
    expect(await call('state')).toMatchObject({ ok: true, data: { ready: true, isAdmin: false } });
  });

  it.each([
    'setup',
    'saveSettings',
    'saveScope',
    'seed',
    'unseed',
    'scan',
    'anchor',
    'commitSample',
    'revealSample',
    'tamper',
    'eraseActor'
  ])('keeps %s for project admins', async (name) => {
    allow.admin = false;
    expect(await call(name, {})).toEqual({ ok: false, error: 'Only project admins can do this.' });
    expect(state.pushed).toEqual([]);
  });

  it('lets a Jira admin manage a project they hold no role in', async () => {
    allow.admin = false;
    allow.jiraAdmin = true;
    expect(await call('scan')).toMatchObject({ ok: true });
  });

  it('checks access to the issue shown in the panel', async () => {
    const issue = await selfApprovedIssue();
    expect(await call('issue', undefined, issue)).toMatchObject({ ok: true, data: { gate: { result: 'FAIL' } } });
    allow.browse = false;
    expect(await call('issue', undefined, issue)).toMatchObject({ ok: false });
  });

  it('refuses to erase a real person by hand', async () => {
    await selfApprovedIssue();
    const [row] = await ctx.db.query<{ pseudonym: string }>('SELECT pseudonym FROM actor_map');
    expect(await call('eraseActor', { pseudonym: row!.pseudonym })).toMatchObject({ ok: false });
  });

  it('rejects a policy link that is not a Confluence page', async () => {
    const input = { controlCode: 'A.8.32-CUSTODY', isEnabled: true, issueTypes: [], policyPage: 'x', policyReviewedAt: null };
    expect(await call('saveScope', input)).toMatchObject({ ok: false, error: expect.stringContaining('Confluence') });
  });

  it('hides internal errors', async () => {
    ctx.db.query = async () => {
      throw new Error('secret table name');
    };
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await call('overview')).toEqual({ ok: false, error: expect.not.stringContaining('secret') });
    log.mockRestore();
  });
});

describe('migrations', () => {
  it('have unique ordered names and fit in one DDL minute', () => {
    const names = MIGRATIONS.map(([name]) => name);
    expect(names).toEqual([...new Set(names)].sort());
    expect(names.at(-1)).toBe(SCHEMA_VERSION);
    expect(names.length).toBeLessThan(24);
  });

  it('can run twice', async () => {
    for (const [, ddl] of MIGRATIONS) await ctx.db.query(ddl);
    await saveScope(ctx.db, PROJECT, {
      controlCode: 'X',
      isEnabled: true,
      issueTypes: [],
      policyPageAri: null,
      policyReviewedAt: null
    });
  });
});
