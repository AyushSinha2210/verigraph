import type { PackCheck } from '../../../../src/core/pack';

const NAMES: Record<PackCheck['id'], string> = {
  chain: 'Snapshot chain',
  roots: 'Merkle roots',
  leaves: 'Individual results',
  anchors: 'Jira history',
  samples: 'Audit samples'
};

/** Used by the Verify button and the offline verifier, so both present the same checks the same way. */
export function CheckList({ ok, checks }: { ok: boolean; checks: readonly PackCheck[] }) {
  return (
    <div class={`verification verification-${ok ? 'ok' : 'broken'}`} role="status">
      <p class="verification-title">{ok ? '✓ The evidence is intact' : '✕ The evidence does not match'}</p>
      <ul>
        {checks.map((check) => (
          <li>
            <span class={check.ok ? 'mark-ok' : 'mark-broken'} aria-label={check.ok ? 'Passed' : 'Failed'}>
              {check.ok ? '✓' : '✕'}
            </span>
            <div>
              <strong>{NAMES[check.id]}</strong>
              <p class="hint">{check.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
