import type { AuditPack, PackCheck } from './core/pack';
import type { Sample } from './data/samples';
import type { ProjectSettings } from './data/settings';
import type { ProjectStatus } from './jira/project';
import type { IssueView } from './services/issueView';
import type { ApprovalGraph, Overview } from './services/overview';
import type { SampleRequest } from './services/samples';
import type { JobState } from './services/scan';
import type { IssueProof } from './services/snapshot';

export interface ProjectState {
  /** False while the database is still being created after installation. */
  ready: boolean;
  isAdmin: boolean;
  projectKey: string;
  settings: ProjectSettings | null;
  liveIssueKey: string | null;
  ledgerIssueKey: string | null;
  job: JobState | null;
  tampered: boolean;
}

export interface ScopeInput {
  controlCode: string;
  isEnabled: boolean;
  issueTypes: string[];
  /** A Confluence page link, a page ARI, or an empty string for none. */
  policyPage: string;
  policyReviewedAt: number | null;
}

export interface EnrichView {
  issue: IssueView;
  fetched: number;
  statuses: Record<string, number>;
}

/** Every call the browser can make. Backend and UI both derive their types from this table. */
export interface Api {
  state: [void, ProjectState];
  setup: [{ demo: boolean }, ProjectState];
  statuses: [void, ProjectStatus[]];
  saveSettings: [Partial<ProjectSettings>, ProjectState];
  saveScope: [ScopeInput, null];
  seed: [void, null];
  unseed: [void, null];
  scan: [void, null];
  overview: [void, Overview];
  graph: [{ demo: boolean }, ApprovalGraph];
  connectGraph: [void, { connected: boolean }];
  enrichProject: [{ offset: number }, { next: number | null; fetched: number; statuses: Record<string, number> }];
  anchor: [void, null];
  verify: [void, { ok: boolean; checks: PackCheck[] }];
  /** The pack without its result records, which follow page by page. */
  exportIndex: [void, AuditPack];
  exportLeaves: [{ offset: number }, { leaves: AuditPack['leaves']; next: number | null }];
  samples: [void, Sample[]];
  commitSample: [SampleRequest, Sample];
  revealSample: [{ id: string }, Sample];
  tamper: [{ on: boolean }, null];
  eraseActor: [{ pseudonym: string }, null];
  issue: [void, IssueView | { isLedger: true } | { notSetUp: true }];
  enrichIssue: [void, EnrichView];
  proof: [void, IssueProof];
  remediate: [{ findings: string[] }, { issueKey: string }];
}

export type ApiName = keyof Api;

export type ApiResult<Name extends ApiName> = { ok: true; data: Api[Name][1] } | { ok: false; error: string };
