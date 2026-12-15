import type { ComponentChildren } from 'preact';
import type { Verdict } from '../../../../src/engine/types';
import { VERDICTS } from '../lib/labels';

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const { label, icon, meaning } = VERDICTS[verdict];
  return (
    <span class={`badge badge-${verdict.toLowerCase()}`} title={meaning}>
      <span class="badge-icon" aria-hidden="true">
        {icon}
      </span>
      {label}
    </span>
  );
}
