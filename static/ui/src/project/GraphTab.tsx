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
