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
