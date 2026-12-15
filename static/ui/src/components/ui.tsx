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

export function DemoTag() {
  return <span class="tag">Demo data</span>;
}

interface ButtonProps {
  children: ComponentChildren;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
  busy?: boolean;
  disabled?: boolean;
}

export function Button({ children, onClick, primary, danger, busy, disabled }: ButtonProps) {
  const kind = primary ? 'button-primary' : danger ? 'button-danger' : '';
  return (
    <button type="button" class={`button ${kind}`} onClick={onClick} disabled={busy || disabled} aria-busy={busy}>
      {busy && <span class="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'good'; children: ComponentChildren }) {
  return (
    <div class={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p class="loading" role="status">
      <span class="spinner" aria-hidden="true" />
      {label}
    </p>
  );
}

interface SectionProps {
  title: string;
  hint?: ComponentChildren;
  actions?: ComponentChildren;
  children: ComponentChildren;
}

export function Section({ title, hint, actions, children }: SectionProps) {
  return (
    <section class="section">
      <header class="section-header">
        <div>
          <h2>{title}</h2>
          {hint && <p class="hint">{hint}</p>}
        </div>
        {actions && <div class="actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** Wraps wide tables so that they scroll on their own and the page never does. */
export function Table({ head, children }: { head: ComponentChildren[]; children: ComponentChildren }) {
  return (
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((cell) => (
              <th scope="col">{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
