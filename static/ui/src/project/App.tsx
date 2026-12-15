import { useEffect, useState } from 'preact/hooks';
import type { ProjectState } from '../../../../src/api';
import type { JobState } from '../../../../src/services/scan';
import { Button, Loading, Notice } from '../components/ui';
import { call } from '../lib/call';
import { useLoad } from '../lib/hooks';
import { EvidenceTab } from './EvidenceTab';
import { FirstRun } from './FirstRun';
import { GraphTab } from './GraphTab';
import { OverviewTab } from './OverviewTab';
import { SamplingTab } from './SamplingTab';
import { SettingsTab } from './SettingsTab';

export interface TabProps {
  state: ProjectState;
  /** Changes whenever a background job finishes, which tells tabs to load again. */
  version: number;
  refresh: () => void;
}

const TABS = {
  Overview: OverviewTab,
  'Approval graph': GraphTab,
  Sampling: SamplingTab,
  Evidence: EvidenceTab,
  Settings: SettingsTab
};

type TabName = keyof typeof TABS;

const JOB_NAMES: Record<JobState['kind'], string> = {
  seed: 'Creating the demo tickets',
  scan: 'Checking every recent change',
  unseed: 'Removing the demo tickets'
};

/** A job that has not reported back for this long was interrupted, so the page stops waiting. */
const JOB_LIMIT_MS = 16 * 60_000;

const isRunning = (job: JobState | null) => job?.state === 'running' && Date.now() - job.at < JOB_LIMIT_MS;
