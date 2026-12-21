import { router } from '@forge/bridge';
import { useState } from 'preact/hooks';
import type { CoverageRow, Overview, Readiness } from '../../../../src/services/overview';
import { LaneSwitch } from '../components/LaneSwitch';
import { VerdictBar } from '../components/VerdictBar';
import { Button, Loading, Notice, Section, Table } from '../components/ui';
import { call } from '../lib/call';
import { formatDateTime, plural } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { CHECK_NAMES, REASONS } from '../lib/labels';
import type { TabProps } from './App';
import { GraphConnect } from './GraphConnect';

function Score({ readiness, snapshot }: { readiness: Readiness; snapshot: Overview['snapshot'] }) {
  return (
    <div class="score">
      <div>
        <p class="score-value">{readiness.percent === null ? '–' : `${readiness.percent}%`}</p>
        <p class="hint">
          {readiness.percent === null ? 'No approved or finished changes yet' : 'of control results pass'}
        </p>
      </div>
      <VerdictBar counts={readiness.counts} />
      <p class="hint">
        {snapshot
          ? `Snapshot ${snapshot.seq}, ${formatDateTime(snapshot.createdAt)}${snapshot.anchorRef ? ', recorded in Jira' : ', not recorded in Jira yet'}`
          : 'No snapshot yet'}
      </p>
    </div>
  );
}

/** The step that shows the engine working on real data: the reader becomes the finding. */
function LiveStep({ issueKey, status }: { issueKey: string; status: string }) {
  return (
    <Notice>
      <strong>See it happen on a real ticket.</strong> Open{' '}
      <button type="button" class="link" onClick={() => void router.open(`/browse/${issueKey}`)}>
        {issueKey}
      </button>
      , which is assigned to you, and move it to “{status}”. Then open the VeriGraph panel on its right side.
    </Notice>
  );
}

function Coverage({ rows }: { rows: readonly CoverageRow[] }) {
  return (
    <Table head={['Check', 'Results', 'Why some are unverified']}>
      {rows.map((row) => (
        <tr>
          <th scope="row">{CHECK_NAMES[row.check]}</th>
          <td>
            <VerdictBar counts={row.counts} />
          </td>
          <td>
            {row.gaps.length === 0 ? (
              <span class="hint">Fully covered</span>
            ) : (
              <ul class="plain">
                {row.gaps.slice(0, 3).map((gap) => (
                  <li>
                    {REASONS[gap.reason]} <span class="hint">({plural(gap.count, 'result')})</span>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function OverviewTab({ state, version, refresh }: TabProps) {
  const { data, error, reload } = useLoad(() => call('overview'), [version]);
  const [choice, setChoice] = useState<boolean | null>(null);
  const { busy, error: scanError, run } = useAction();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading label="Adding up the results" />;

  const demo = choice ?? (data.live.percent === null && data.demo.percent !== null);
  const coverage = demo ? data.coverage.demo : data.coverage.live;
  return (
    <>
      {state.liveIssueKey && <LiveStep issueKey={state.liveIssueKey} status={state.settings!.approvedStatusNames[0]!} />}
      <Section
        title="Audit readiness"
        actions={
          <>
            {data.demo.percent !== null && <LaneSwitch demo={demo} onChange={setChoice} />}
            {state.isAdmin && (
              <Button busy={busy !== null} onClick={() => run('scan', () => call('scan').then(refresh))}>
                Check now
              </Button>
            )}
          </>
        }
      >
        {scanError && <Notice tone="error">{scanError}</Notice>}
        <Score readiness={demo ? data.demo : data.live} snapshot={data.snapshot} />
      </Section>
      <Section title="Controls">
        <Table head={['Control', 'What it requires', 'Results']}>
          {data.controls
            .filter((row) => row.scope.isEnabled)
            .map((row) => (
              <tr>
                <th scope="row">
                  {row.control.code}
                  <span class="hint block">{row.control.framework}</span>
                </th>
                <td>{row.control.title}</td>
                <td>
                  <VerdictBar counts={demo ? row.demo : row.live} />
                </td>
              </tr>
            ))}
        </Table>
      </Section>
      <Section
        title="Evidence coverage"
        hint="Unverified means the evidence is missing. VeriGraph never counts it as a pass. Teams, pull requests and policy owners come from Teamwork Graph, which needs your permission."
        actions={!demo && <GraphConnect onDone={reload} />}
      >
        {coverage.length > 0 ? <Coverage rows={coverage} /> : <p class="hint">There are no results to explain yet.</p>}
      </Section>
    </>
  );
}
