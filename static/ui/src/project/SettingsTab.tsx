import { useState } from 'preact/hooks';
import type { ControlRow } from '../../../../src/services/overview';
import { Button, Loading, Notice, Section } from '../components/ui';
import { call } from '../lib/call';
import { fromDateInput, toDateInput } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import type { TabProps } from './App';

function Rules({ state, refresh }: TabProps) {
  const statuses = useLoad(() => call('statuses'), []);
  const settings = state.settings!;
  const [form, setForm] = useState({
    approvedStatusNames: settings.approvedStatusNames,
    approverFieldId: settings.approverFieldId ?? '',
    windowDays: String(settings.windowDays),
    share: String(Math.round(settings.maxApproverShare * 100)),
    minChanges: String(settings.minChangesForShare),
    tamperDemoEnabled: settings.tamperDemoEnabled
  });
  const { busy, error, run } = useAction();
  const set = (change: Partial<typeof form>) => setForm((current) => ({ ...current, ...change }));
  const toggle = (name: string, on: boolean) =>
    set({
      approvedStatusNames: on
        ? [...form.approvedStatusNames, name]
        : form.approvedStatusNames.filter((current) => current !== name)
    });

  const save = async () => {
    await call('saveSettings', {
      approvedStatusNames: form.approvedStatusNames,
      approverFieldId: form.approverFieldId.trim() || null,
      windowDays: Number(form.windowDays),
      maxApproverShare: Number(form.share) / 100,
      minChangesForShare: Number(form.minChanges),
      tamperDemoEnabled: form.tamperDemoEnabled
    });
    refresh();
  };

  return (
    <Section title="Approval rules" hint="Saving checks every recent change again.">
      <div class="form">
        <fieldset>
          <legend>Statuses that count as approved</legend>
          {statuses.data?.map(({ name }) => (
            <label class="check">
              <input
                type="checkbox"
                checked={form.approvedStatusNames.includes(name)}
                onChange={(event) => toggle(name, event.currentTarget.checked)}
              />
              {name}
            </label>
          ))}
          {statuses.error && <Notice tone="error">{statuses.error}</Notice>}
        </fieldset>
        <label>
          Approver field ID (optional)
          <input
            type="text"
            placeholder="customfield_10050"
            value={form.approverFieldId}
            onInput={(event) => set({ approverFieldId: event.currentTarget.value })}
          />
          <span class="hint">Used only when the history shows no approval.</span>
        </label>
        <label>
          Days of history to check
          <input type="number" min="7" max="365" value={form.windowDays} onInput={(event) => set({ windowDays: event.currentTarget.value })} />
        </label>
        <label>
          Flag an approver above this share (%)
          <input type="number" min="10" max="100" value={form.share} onInput={(event) => set({ share: event.currentTarget.value })} />
          <span class="hint">Share of one person’s changes that the same approver signs off.</span>
        </label>
        <label>
          Changes needed before the share counts
          <input type="number" min="2" max="100" value={form.minChanges} onInput={(event) => set({ minChanges: event.currentTarget.value })} />
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={form.tamperDemoEnabled}
            onChange={(event) => set({ tamperDemoEnabled: event.currentTarget.checked })}
          />
          Show the tamper demo on the Evidence tab
        </label>
        <Button primary busy={busy !== null} disabled={form.approvedStatusNames.length === 0} onClick={() => run('save', save)}>
          Save rules
        </Button>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Section>
  );
}

function ControlCard({ row, refresh }: { row: ControlRow; refresh: () => void }) {
  const { control, scope } = row;
  const [form, setForm] = useState({
    isEnabled: scope.isEnabled,
    issueTypes: scope.issueTypes.join(', '),
    policyPage: scope.policyPageAri ?? '',
    reviewed: scope.policyReviewedAt === null ? '' : toDateInput(scope.policyReviewedAt)
  });
  const { busy, error, run } = useAction();
  const set = (change: Partial<typeof form>) => setForm((current) => ({ ...current, ...change }));
  const usesPolicy = control.checks.includes('I5');
  const usesReviewDate = control.checks.includes('POLICY_AGE');

  const save = async () => {
    await call('saveScope', {
      controlCode: control.code,
      isEnabled: form.isEnabled,
      issueTypes: form.issueTypes.split(',').map((name) => name.trim()).filter(Boolean),
      policyPage: form.policyPage.trim(),
      policyReviewedAt: fromDateInput(form.reviewed)
    });
    refresh();
  };

  return (
    <details class="drawer">
      <summary>
        {control.code}: {control.title}
        {!scope.isEnabled && <span class="tag">Off</span>}
      </summary>
      <div class="form">
        <label class="check">
          <input type="checkbox" checked={form.isEnabled} onChange={(event) => set({ isEnabled: event.currentTarget.checked })} />
          Check this control
        </label>
        <label>
          Issue types
          <input type="text" placeholder="All issue types" value={form.issueTypes} onInput={(event) => set({ issueTypes: event.currentTarget.value })} />
          <span class="hint">Separate names with commas.</span>
        </label>
        {usesPolicy && (
          <label>
            Policy page in Confluence
            <input type="text" placeholder="Paste the page link" value={form.policyPage} onInput={(event) => set({ policyPage: event.currentTarget.value })} />
          </label>
        )}
        {usesReviewDate && (
          <label>
            Policy last reviewed on
            <input type="date" value={form.reviewed} onInput={(event) => set({ reviewed: event.currentTarget.value })} />
          </label>
        )}
        <Button busy={busy !== null} onClick={() => run('save', save)}>
          Save control
        </Button>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </details>
  );
}

function DemoData({ state, refresh }: TabProps) {
  const { busy, error, run } = useAction();
  const seeded = state.liveIssueKey !== null;
  const change = () => run('demo', () => call(seeded ? 'unseed' : 'seed').then(refresh));
  return (
    <Section
      title="Demo data"
      hint={
        seeded
          ? 'Removing it deletes the 13 demo tickets from Jira, including your live ticket.'
          : 'Adds 12 tickets with made-up people and one real ticket assigned to you.'
      }
      actions={
        <Button danger={seeded} busy={busy !== null} onClick={change}>
          {seeded ? 'Delete demo tickets' : 'Add demo tickets'}
        </Button>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
    </Section>
  );
}

export function SettingsTab(props: TabProps) {
  const { data, error } = useLoad(() => call('overview'), [props.version]);
  if (!props.state.isAdmin) return <Notice>Only project admins can change these settings.</Notice>;
  return (
    <>
      <Rules {...props} />
      <Section title="Controls" hint="Choose which controls apply and link the policy each one follows.">
        {error && <Notice tone="error">{error}</Notice>}
        {!data && !error && <Loading label="Loading controls" />}
        {data?.controls.map((row) => (
          <ControlCard key={row.control.code} row={row} refresh={props.refresh} />
        ))}
      </Section>
      <DemoData {...props} />
    </>
  );
}
