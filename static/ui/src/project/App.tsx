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
