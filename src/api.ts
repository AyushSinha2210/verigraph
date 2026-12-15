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
