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

export function App() {
  const { data: state, error, reload } = useLoad(() => call('state'), []);
  const [tab, setTab] = useState<TabName>('Overview');
  const waiting = state !== null && (!state.ready || isRunning(state.job));

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(reload, 3000);
    return () => clearTimeout(timer);
  }, [waiting, state, reload]);

  if (error) {
    return (
      <Notice tone="error">
        {error} <Button onClick={reload}>Try again</Button>
      </Notice>
    );
  }
  if (!state) return <Loading label="Opening VeriGraph" />;
  if (!state.ready) return <Loading label="Preparing the database. This takes about a minute after installing." />;
  if (!state.settings) return <FirstRun state={state} refresh={reload} />;

  const Tab = TABS[tab];
  const version = state.job && !isRunning(state.job) ? state.job.at : 0;
  return (
    <main>
      <header class="page-header">
        <h1>VeriGraph</h1>
        <p class="hint">Checks that change approvals in {state.projectKey} were independent.</p>
      </header>
      {isRunning(state.job) && <Loading label={`${JOB_NAMES[state.job!.kind]}. You can keep working.`} />}
      {state.job?.state === 'failed' && <Notice tone="error">{state.job.message}</Notice>}
      <nav class="tabs" aria-label="VeriGraph sections">
        {(Object.keys(TABS) as TabName[]).map((name) => (
          <button type="button" aria-current={name === tab ? 'page' : undefined} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </nav>
      <Tab state={state} version={version} refresh={reload} />
    </main>
  );
}
