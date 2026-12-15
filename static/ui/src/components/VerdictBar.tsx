import type { Verdict } from '../../../../src/engine/types';
import { VERDICTS } from '../lib/labels';

const ORDER: Verdict[] = ['PASS', 'DRIFT', 'FAIL', 'UNVERIFIED'];

/** Shows how results split. The counts beside it carry the meaning without relying on color. */
export function VerdictBar({ counts }: { counts: Record<Verdict, number> }) {
  const present = ORDER.filter((verdict) => counts[verdict] > 0);
  if (present.length === 0) return <span class="hint">No results</span>;
  return (
    <div class="verdict-bar">
      <div class="verdict-track" aria-hidden="true">
        {present.map((verdict) => (
          <span
            class={`fill-${verdict.toLowerCase()}`}
            style={{ flexGrow: counts[verdict] }}
            title={`${VERDICTS[verdict].label}: ${counts[verdict]}`}
          />
        ))}
      </div>
      <ul class="verdict-counts">
        {present.map((verdict) => (
          <li>
            <span class={`key fill-${verdict.toLowerCase()}`} aria-hidden="true" />
            {counts[verdict]} {VERDICTS[verdict].label.toLowerCase()}
          </li>
        ))}
      </ul>
    </div>
  );
}
