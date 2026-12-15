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
