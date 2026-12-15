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
