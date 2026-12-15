import { loadIssueLeaves, listFailing } from '../data/evaluations';
import { listSamples } from '../data/samples';
import { latestSnapshot } from '../data/snapshots';
import { computeGate } from '../engine/gate';
import type { Reason } from '../engine/types';
import { assertIssueKey, assertProjectKey, projectOf } from '../jira/client';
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
