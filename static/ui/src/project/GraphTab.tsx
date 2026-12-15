import { useState } from 'preact/hooks';
import type { ApprovalGraph } from '../../../../src/services/overview';
import { GraphChart } from '../components/GraphChart';
import { LaneSwitch } from '../components/LaneSwitch';
import { Button, Loading, Notice, Section, Table } from '../components/ui';
import { call } from '../lib/call';
import { nameOf, plural } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { explain } from '../lib/labels';
import type { TabProps } from './App';

function Findings({ graph }: { graph: ApprovalGraph }) {
  const findings = graph.findings.map(({ reason, actors, share }) =>
    explain(
      {
        id: 'I4',
        verdict: 'FAIL',
        reason,
        detail: { actors, ...(share === undefined ? {} : { sharePercent: Math.round(share * 100) }) }
      },
      graph.names
    )
  );
  const own = graph.selfApprovals.map(
    (edge) => `${nameOf(graph.names, edge.approverPs)} approved ${plural(edge.count, 'change')} of their own.`
  );
  const all = [...own, ...findings];
  if (all.length === 0) return <Notice tone="good">No self-approvals, rings or concentrated approvals found.</Notice>;
  return (
    <ul class="findings">
      {all.map((text) => (
        <li>{text}</li>
      ))}
    </ul>
  );
}

function EraseDemo({ graph, onDone }: { graph: ApprovalGraph; onDone: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Section
      title="Erase a person"
      hint="When someone closes their Atlassian account, VeriGraph deletes who they were and keeps the proof valid. Try it on a made-up person, then press Verify on the Evidence tab."
    >
      <div class="actions">
        {Object.entries(graph.names).map(([pseudonym, name]) => (
          <Button
            disabled={busy !== null}
            busy={busy === pseudonym}
            onClick={() => run(pseudonym, () => call('eraseActor', { pseudonym }).then(onDone))}
          >
            Erase {name}
          </Button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </Section>
  );
}

export function GraphTab({ state, version }: TabProps) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const demo = choice ?? state.liveIssueKey !== null;
  const { data, error, reload } = useLoad(() => call('graph', { demo }), [demo, version]);

  return (
    <>
      <Section
        title="Who approves whose changes"
        hint={`Approvals from the last ${state.settings!.windowDays} days, read from Jira’s issue history.`}
        actions={<LaneSwitch demo={demo} onChange={setChoice} />}
      >
        {error && <Notice tone="error">{error}</Notice>}
        {!data && !error && <Loading label="Reading the approval history" />}
        {data && data.edges.length + data.selfApprovals.length === 0 && (
          <p class="hint">No approvals yet. They appear here when people move changes to an approved status.</p>
        )}
        {data && data.edges.length + data.selfApprovals.length > 0 && (
          <>
            <Findings graph={data} />
            {data.edges.length > 0 && <GraphChart graph={data} />}
            <details class="drawer">
              <summary>Show as a table</summary>
              <Table head={['Did the work', 'Approved it', 'Changes', 'Same team']}>
                {[...data.selfApprovals.map((edge) => ({ ...edge, sameTeam: false })), ...data.edges].map((edge) => (
                  <tr>
                    <td>{nameOf(data.names, edge.implementerPs)}</td>
                    <td>{nameOf(data.names, edge.approverPs)}</td>
                    <td class="number">{edge.count}</td>
                    <td>{edge.sameTeam ? 'Yes' : ''}</td>
                  </tr>
                ))}
              </Table>
            </details>
          </>
        )}
      </Section>
      {demo && state.isAdmin && data && Object.keys(data.names).length > 0 && (
        <EraseDemo graph={data} onDone={reload} />
      )}
    </>
  );
}
