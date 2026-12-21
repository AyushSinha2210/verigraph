import { loadIssueLeaves, listFailing } from '../data/evaluations';
import { listSamples } from '../data/samples';
import { latestSnapshot } from '../data/snapshots';
import { computeGate } from '../engine/gate';
import type { Reason } from '../engine/types';
import { assertIssueKey, assertProjectKey, projectOf } from '../jira/client';
import { jiraAsUser } from '../jira/forgeJira';
import { issueIdentity } from '../jira/issues';
import { ForbiddenError, canBrowseIssue, canBrowseProject } from '../jira/permissions';
import { fetchProject } from '../jira/project';
import { type Ctx, UserError } from '../services/context';
import { loadOverview } from '../services/overview';
import { createContext, isReady } from './runtime';

interface ActionContext {
  accountId?: string;
  principal?: { accountId?: string };
  installContext?: string;
}

interface ActionPayload {
  projectKey?: string;
  issueKey?: string;
  context?: { jira?: { projectKey?: string; issueKey?: string } };
}

/** Every answer names the snapshot behind it, so a chat reply can be traced to verifiable evidence. */
interface Envelope {
  asOf: string;
  snapshotSeq: number | null;
  snapshotHash: string | null;
  isFixture: boolean;
  unverifiedReasons: Reason[];
}

type ActionResponse = (Envelope & Record<string, unknown>) | { error: string };

async function envelope(
  ctx: Ctx,
  projectKey: string,
  isFixture: boolean,
  unverifiedReasons: readonly Reason[]
): Promise<Envelope> {
  const snapshot = await latestSnapshot(ctx.db, projectKey);
  return {
    asOf: new Date(ctx.now()).toISOString(),
    snapshotSeq: snapshot?.seq ?? null,
    snapshotHash: snapshot?.snapshotHash ?? null,
    isFixture,
    unverifiedReasons: [...new Set(unverifiedReasons)]
  };
}

/** Language models write these inputs, so a malformed key falls back to the issue on screen. */
function firstValid(assert: (value: unknown) => string, ...candidates: unknown[]): string | null {
  for (const candidate of candidates) {
    try {
      return assert(typeof candidate === 'string' ? candidate.trim().toUpperCase() : candidate);
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

type Handler = (ctx: Ctx, key: string) => Promise<ActionResponse>;

/** Inputs never decide access. Jira is asked every time, as the person who is calling. */
function action(scope: 'project' | 'issue', handle: Handler) {
  return async (payload: ActionPayload, context: ActionContext): Promise<ActionResponse> => {
    try {
      if (!(await isReady())) throw new UserError('VeriGraph is still setting up. Try again in a few minutes.');
      const ctx = await createContext(context.installContext);
      if (!(context.principal?.accountId ?? context.accountId)) throw new ForbiddenError('No account');
      const screen = payload.context?.jira;
      if (scope === 'project') {
        const projectKey = firstValid(assertProjectKey, payload.projectKey, screen?.projectKey);
        if (!projectKey) throw new UserError('Give a Jira project key, for example PAY.');
        const project = await fetchProject(ctx.jira, projectKey);
        if (!(await canBrowseProject(jiraAsUser, project.id))) throw new ForbiddenError('No access');
        return await handle(ctx, projectKey);
      }
      const issueKey = firstValid(assertIssueKey, payload.issueKey, screen?.issueKey);
      if (!issueKey) throw new UserError('Give a Jira issue key, for example PAY-12.');
      const issue = await issueIdentity(ctx.jira, issueKey);
      if (!(await canBrowseIssue(jiraAsUser, issue.id))) throw new ForbiddenError('No access');
      return await handle(ctx, issue.issueKey);
    } catch (error) {
      // Forge asks the person for consent when it receives this error.
      if (error instanceof Error && error.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
      if (error instanceof UserError) return { error: error.message };
      // Missing and forbidden look the same, so nobody can probe for hidden projects or issues.
      const status = error instanceof Error && 'status' in error ? error.status : null;
      if (error instanceof ForbiddenError || status === 404) return { error: 'Not found, or you do not have access.' };
      console.error('Action failed', error);
      return { error: 'VeriGraph could not answer this. Try again in a moment.' };
    }
  };
}

export const getAuditReadiness = action('project', async (ctx, projectKey) => {
  const { live, demo, controls, coverage } = await loadOverview(ctx, projectKey);
  const gaps = coverage.live.flatMap((row) => row.gaps.map((gap) => gap.reason));
  return {
    ...(await envelope(ctx, projectKey, false, gaps)),
    projectKey,
    readinessPercent: live.percent,
    results: live.counts,
    demoData: { readinessPercent: demo.percent, results: demo.counts },
    controls: controls.map((row) => ({ code: row.control.code, title: row.control.title, results: row.live }))
  };
});

async function issueLeaves(ctx: Ctx, issueKey: string) {
  const leaves = (await loadIssueLeaves(ctx.db, projectOf(issueKey), issueKey)).map(({ leaf }) => leaf);
  if (leaves.length === 0) throw new UserError('VeriGraph has not checked this issue yet. Open its VeriGraph panel.');
  return leaves;
}

export const evaluateIssueCompliance = action('issue', async (ctx, issueKey) => {
  const leaves = await issueLeaves(ctx, issueKey);
  const unverified = leaves.flatMap((leaf) =>
    leaf.checks.flatMap((check) => (check.verdict === 'UNVERIFIED' && check.reason ? [check.reason] : []))
  );
  return {
    ...(await envelope(ctx, projectOf(issueKey), leaves[0]!.isFixture, unverified)),
    issueKey,
    results: leaves.map((leaf) => ({
      control: leaf.controlCode,
      result: leaf.result,
      checks: leaf.checks.map(({ id, verdict, reason }) => ({ id, verdict, reason }))
    }))
  };
});

export const gateCheck = action('issue', async (ctx, issueKey) => {
  const leaves = await issueLeaves(ctx, issueKey);
  const gate = computeGate(
    leaves.map(({ controlCode, result, checks }) => ({ controlCode, result, checks })),
    0,
    ctx.now()
  );
  return {
    ...(await envelope(ctx, projectOf(issueKey), leaves[0]!.isFixture, [])),
    issueKey,
    gate: gate.result,
    reason: gate.summary || 'An independent approval is on record.',
    failedControls: gate.controls
  };
});

/** Keeps the answer far below the response limit even in a project with thousands of failures. */
const MAX_FAILING = 50;

export const listFailingControls = action('project', async (ctx, projectKey) => {
  const failing = await listFailing(ctx.db, projectKey, MAX_FAILING + 1);
  return {
    ...(await envelope(ctx, projectKey, failing.length > 0 && failing.every((item) => item.isFixture), [])),
    projectKey,
    findings: failing.slice(0, MAX_FAILING),
    hasMore: failing.length > MAX_FAILING
  };
});

export const drawAuditSample = action('project', async (ctx, projectKey) => {
  const sample = (await listSamples(ctx.db, projectKey)).find((candidate) => candidate.seed !== null);
  if (!sample) {
    throw new UserError('No sample has been drawn. A project admin can commit one on the VeriGraph page, under Sampling.');
  }
  return {
    ...(await envelope(ctx, projectKey, sample.population.includeFixtures, [])),
    projectKey,
    sampleId: sample.id,
    control: sample.population.controlCode,
    populationSize: sample.population.issueKeys.length,
    populationHash: sample.populationHash,
    seed: sample.seed,
    seedSource: sample.seedSource,
    selectedIssues: sample.selectedKeys
  };
});
