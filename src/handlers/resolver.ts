import Resolver from '@forge/resolver';
import type { Api, ApiName, ApiResult, ProjectState } from '../api';
import { eraseActor, findActors } from '../data/actors';
import { loadControls, saveScope, toPageAri } from '../data/controls';
import { listApprovedIssues } from '../data/edges';
import { listSeeded } from '../data/fixtures';
import { LockedError } from '../data/lock';
import { listSamples } from '../data/samples';
import { DEFAULT_SETTINGS, type ProjectSettings, getSettings, mergeSettings, saveSettings } from '../data/settings';
import { graphAsUser } from '../graph/forgeGraph';
import { assertIssueKey, assertProjectKey, projectOf } from '../jira/client';
import { jiraAsUser } from '../jira/forgeJira';
import { getLedger } from '../jira/ledger';
import { ForbiddenError, canAdminister, canBrowseIssue, canBrowseProject } from '../jira/permissions';
import { detectApprovedStatuses, fetchStatuses } from '../jira/project';
import { type Ctx, UserError } from '../services/context';
import { MAX_ISSUES_PER_CALL, enrichIssues } from '../services/enrich';
import { toIssueView, viewIssue } from '../services/issueView';
import { loadApprovalGraph, loadOverview } from '../services/overview';
import { createRemediation } from '../services/remediation';
import { commitSample, revealSample } from '../services/samples';
import { getJob, setJob } from '../services/scan';
import { anchorProject, buildPackIndex, packLeaves, proveIssue, verifyProject } from '../services/snapshot';
import { isTampered, tamperDemo, undoTamper } from '../services/tamper';
import { type Job, enqueue } from './queue';
import { createContext, isReady } from './runtime';

/** Who is calling and from where. Forge supplies all of it, so none of it can be forged in the browser. */
interface Caller {
  ctx: Ctx;
  accountId: string;
  cloudId: string;
  projectKey: string;
  projectId: string;
  issue: { id: string; key: string } | null;
}

interface ForgeRequest {
  payload?: unknown;
  context: {
    accountId?: string;
    cloudId?: string;
    installContext?: string;
    extension?: { project?: { id: string; key: string }; issue?: { id: string; key: string } };
  };
}

async function identify({ context }: ForgeRequest): Promise<Caller> {
  const { accountId, cloudId, extension } = context;
  const project = extension?.project;
  if (!accountId || !cloudId || !project) throw new ForbiddenError('Sign in to Jira to use VeriGraph.');
  return {
    ctx: await createContext(context.installContext ?? cloudId),
    accountId,
    cloudId,
    projectKey: assertProjectKey(project.key),
    projectId: project.id,
    issue: extension?.issue ?? null
  };
}

type Access = 'browse' | 'admin' | 'issue';

async function authorise(caller: Caller, access: Access): Promise<void> {
  const { jira } = caller.ctx;
  const granted =
    access === 'issue'
      ? caller.issue !== null && (await canBrowseIssue(jira, caller.accountId, caller.issue.id))
      : access === 'admin'
        ? await canAdminister(jira, caller.accountId, caller.projectId)
        : await canBrowseProject(jira, caller.accountId, caller.projectId);
  if (!granted) {
    throw new ForbiddenError(
      access === 'admin' ? 'Only project admins can do this.' : 'You do not have access to this in Jira.'
    );
  }
}

async function requireSettings({ ctx, projectKey }: Caller): Promise<ProjectSettings> {
  const settings = await getSettings(ctx.db, projectKey);
  if (!settings) throw new UserError('Set up VeriGraph on the project page first.');
  return settings;
}

async function loadState(caller: Caller): Promise<ProjectState> {
  const { ctx, projectKey, projectId, accountId } = caller;
  const isAdmin = await canAdminister(ctx.jira, accountId, projectId);
  if (!(await isReady())) {
    await enqueue([{ type: 'migrate' }]);
    return {
      ready: false,
      isAdmin,
      projectKey,
      settings: null,
      liveIssueKey: null,
      ledgerIssueKey: null,
      job: null,
      tampered: false
    };
  }
  const [settings, seeded, ledger, job, tampered] = await Promise.all([
    getSettings(ctx.db, projectKey),
    listSeeded(ctx.db, projectKey),
    getLedger(ctx.db, projectKey),
    getJob(ctx.db, projectKey),
    isTampered(ctx, projectKey)
  ]);
  return {
    ready: true,
    isAdmin,
    projectKey,
    settings,
    liveIssueKey: seeded.find((entry) => entry.kind === 'live')?.issueKey ?? null,
    ledgerIssueKey: ledger?.issueKey ?? null,
    job,
    tampered
  };
}

/** Marks the job as running before it is queued, so the page shows progress right away. */
async function startJob({ ctx, projectKey }: Caller, job: Exclude<Job, { type: 'migrate' }>): Promise<null> {
  await setJob(ctx.db, projectKey, { kind: job.type, state: 'running', at: ctx.now(), message: '' });
  await enqueue([job]);
  return null;
}

const toOffset = (value: unknown) => Math.max(0, Math.trunc(Number(value) || 0));

const resolver = new Resolver();

/** Wraps each call with identity, permission and error handling, so no handler can leave one out. */
function define<Name extends ApiName>(
  name: Name,
  access: Access,
  handle: (caller: Caller, input: Api[Name][0]) => Promise<Api[Name][1]>
): void {
  resolver.define(name, async (request: unknown): Promise<ApiResult<Name>> => {
    const { payload } = request as ForgeRequest;
    try {
      const caller = await identify(request as ForgeRequest);
      await authorise(caller, access);
      return { ok: true, data: await handle(caller, payload as Api[Name][0]) };
    } catch (error) {
      // Forge opens its consent screen when it receives this error, so it must not be swallowed.
      if (error instanceof Error && error.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
      if (error instanceof UserError || error instanceof ForbiddenError || error instanceof LockedError) return { ok: false, error: error.message };
      console.error(`Call ${name} failed`, error);
      return { ok: false, error: 'VeriGraph could not finish this. Try again in a moment.' };
    }
  });
}

define('state', 'browse', loadState);

define('setup', 'admin', async (caller, input) => {
  const { ctx, projectKey, accountId } = caller;
  if (!(await getSettings(ctx.db, projectKey))) {
    const approvedStatusNames = detectApprovedStatuses(await fetchStatuses(ctx.jira, projectKey));
    await saveSettings(ctx.db, projectKey, mergeSettings(DEFAULT_SETTINGS, { approvedStatusNames }), ctx.now());
    await startJob(
      caller,
      input?.demo === true ? { type: 'seed', projectKey, accountId } : { type: 'scan', projectKey, anchor: false }
    );
  }
  return loadState(caller);
});

define('statuses', 'browse', ({ ctx, projectKey }) => fetchStatuses(ctx.jira, projectKey));

define('saveSettings', 'admin', async (caller, input) => {
  const { ctx, projectKey } = caller;
  const merged = mergeSettings(await requireSettings(caller), input ?? {});
  await saveSettings(ctx.db, projectKey, merged, ctx.now());
  await startJob(caller, { type: 'scan', projectKey, anchor: false });
  return loadState(caller);
});

define('saveScope', 'admin', async (caller, input) => {
  const { ctx, projectKey, cloudId } = caller;
  const controls = await loadControls(ctx.db, projectKey);
  if (!controls.some(({ control }) => control.code === input.controlCode)) throw new UserError('Unknown control.');
  const policyPageAri = input.policyPage ? toPageAri(String(input.policyPage), cloudId) : null;
  if (input.policyPage && !policyPageAri) throw new UserError('Paste the full link of a Confluence page.');
  await saveScope(ctx.db, projectKey, {
    controlCode: input.controlCode,
    isEnabled: input.isEnabled === true,
    issueTypes: Array.isArray(input.issueTypes) ? input.issueTypes.map(String).slice(0, 50) : [],
    policyPageAri,
    policyReviewedAt: Number.isFinite(input.policyReviewedAt) ? input.policyReviewedAt : null
  });
  return startJob(caller, { type: 'scan', projectKey, anchor: false });
});

define('seed', 'admin', async (caller) => {
  await requireSettings(caller);
  return startJob(caller, { type: 'seed', projectKey: caller.projectKey, accountId: caller.accountId });
});

define('unseed', 'admin', (caller) => startJob(caller, { type: 'unseed', projectKey: caller.projectKey }));

define('scan', 'admin', (caller) =>
  startJob(caller, { type: 'scan', projectKey: caller.projectKey, anchor: false })
);

define('overview', 'browse', ({ ctx, projectKey }) => loadOverview(ctx, projectKey));

define('graph', 'browse', async (caller, input) =>
  loadApprovalGraph(caller.ctx, caller.projectKey, await requireSettings(caller), input?.demo === true)
);

define('connectGraph', 'browse', async () => ({ connected: await graphAsUser.connect() }));

define('enrichProject', 'browse', async (caller, input) => {
  const { ctx, projectKey, cloudId, accountId } = caller;
  const offset = toOffset(input?.offset);
  const keys = await listApprovedIssues(ctx.db, projectKey, offset, MAX_ISSUES_PER_CALL);
  if (keys.length === 0) return { next: null, fetched: 0, statuses: {} };
  const settings = await requireSettings(caller);
  const { enrich } = await enrichIssues(
    ctx,
    graphAsUser,
    { projectKey, issueKeys: keys, cloudId, accountId },
    settings
  );
  return { next: keys.length === MAX_ISSUES_PER_CALL ? offset + keys.length : null, ...enrich };
});

define('anchor', 'admin', async ({ ctx, projectKey }) => {
  await anchorProject(ctx, projectKey);
  return null;
});

define('verify', 'browse', ({ ctx, projectKey }) => verifyProject(ctx, projectKey));

define('exportIndex', 'browse', ({ ctx, projectKey }) => buildPackIndex(ctx, projectKey));

define('exportLeaves', 'browse', ({ ctx, projectKey }, input) => packLeaves(ctx, projectKey, toOffset(input?.offset)));

define('samples', 'browse', ({ ctx, projectKey }) => listSamples(ctx.db, projectKey));

define('commitSample', 'admin', ({ ctx, projectKey }, input) => commitSample(ctx, projectKey, input));

define('revealSample', 'admin', ({ ctx, projectKey }, input) => revealSample(ctx, projectKey, String(input?.id)));

define('tamper', 'admin', async (caller, input) => {
  if (input?.on === true) await tamperDemo(caller.ctx, caller.projectKey, await requireSettings(caller));
  else await undoTamper(caller.ctx, caller.projectKey);
  return null;
});

define('eraseActor', 'admin', async ({ ctx }, input) => {
  const [actor] = await findActors(ctx.db, [String(input?.pseudonym)]);
  // Real people are erased when Atlassian reports a closed account, not at one admin's choice.
  if (!actor?.isDemo) throw new UserError('Only demo people can be erased by hand.');
  await eraseActor(ctx.db, actor.pseudonym, ctx.now());
  return null;
});

/** The panel's own issue decides the project, because an issue can be shown outside its project. */
function issueOf(caller: Caller): { issueKey: string; caller: Caller } {
  const issueKey = assertIssueKey(caller.issue?.key);
  return { issueKey, caller: { ...caller, projectKey: projectOf(issueKey) } };
}

define('issue', 'issue', async (original) => {
  const { issueKey, caller } = issueOf(original);
  const settings = (await isReady()) ? await getSettings(caller.ctx.db, caller.projectKey) : null;
  return settings ? viewIssue(caller.ctx, caller.projectKey, issueKey, settings) : { notSetUp: true };
});

define('enrichIssue', 'issue', async (original) => {
  const { issueKey, caller } = issueOf(original);
  await graphAsUser.connect();
  const { ctx, projectKey, cloudId, accountId } = caller;
  const { result, enrich } = await enrichIssues(
    ctx,
    graphAsUser,
    { projectKey, issueKeys: [issueKey], cloudId, accountId },
    await requireSettings(caller)
  );
  if (!result.issues[0]) throw new UserError('VeriGraph cannot read this issue.');
  return { issue: await toIssueView(ctx, projectKey, result.issues[0]), ...enrich };
});

define('proof', 'issue', (original) => {
  const { issueKey, caller } = issueOf(original);
  return proveIssue(caller.ctx, caller.projectKey, issueKey);
});

define('remediate', 'issue', (original, input) => {
  const { issueKey, caller } = issueOf(original);
  const findings = (Array.isArray(input?.findings) ? input.findings : []).slice(0, 10).map((f) => String(f).slice(0, 300));
  return createRemediation(jiraAsUser, caller.projectKey, issueKey, findings);
});

export const resolverHandler = resolver.getDefinitions();
