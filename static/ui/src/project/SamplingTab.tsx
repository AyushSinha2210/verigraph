import { useState } from 'preact/hooks';
import type { Sample } from '../../../../src/data/samples';
import { Button, Loading, Notice, Section } from '../components/ui';
import { call } from '../lib/call';
import { formatDate, fromDateInput, plural, shortHash, toDateInput } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import type { TabProps } from './App';

const DAY = 86_400_000;

function CommitForm({ state, onDone }: { state: TabProps['state']; onDone: () => void }) {
  const overview = useLoad(() => call('overview'), []);
  const [form, setForm] = useState({
    controlCode: 'CC8.1-APPROVAL',
    from: toDateInput(Date.now() - 90 * DAY),
    to: toDateInput(Date.now()),
    size: '5',
    includeFixtures: state.liveIssueKey !== null,
    auditorSeed: ''
  });
  const { busy, error, run } = useAction();
  const set = (change: Partial<typeof form>) => setForm((current) => ({ ...current, ...change }));

  const commit = async () => {
    await call('commitSample', {
      controlCode: form.controlCode,
      from: fromDateInput(form.from) ?? NaN,
      to: fromDateInput(form.to, true) ?? NaN,
      size: Number(form.size),
      includeFixtures: form.includeFixtures,
      auditorSeed: form.auditorSeed.trim() || null
    });
    onDone();
  };

  return (
    <form
      class="form"
      onSubmit={(event) => {
        event.preventDefault();
        void run('commit', commit);
      }}
    >
      <label>
        Control
        <select value={form.controlCode} onChange={(event) => set({ controlCode: event.currentTarget.value })}>
          {overview.data?.controls.map(({ control }) => (
            <option value={control.code}>
              {control.code}: {control.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Approved from
        <input type="date" value={form.from} onInput={(event) => set({ from: event.currentTarget.value })} />
      </label>
      <label>
        Approved to
        <input type="date" value={form.to} onInput={(event) => set({ to: event.currentTarget.value })} />
      </label>
      <label>
        Sample size
        <input type="number" min="1" max="100" value={form.size} onInput={(event) => set({ size: event.currentTarget.value })} />
      </label>
      <label>
        Auditor’s seed (optional)
        <input
          type="text"
          value={form.auditorSeed}
          placeholder="Leave empty to use the next ledger entry"
          onInput={(event) => set({ auditorSeed: event.currentTarget.value })}
        />
      </label>
      <label class="check">
        <input
          type="checkbox"
          checked={form.includeFixtures}
          onChange={(event) => set({ includeFixtures: event.currentTarget.checked })}
        />
        Include demo data
      </label>
      <Button primary busy={busy !== null} onClick={() => run('commit', commit)}>
        Commit population
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

function SampleCard({ sample, state, onDone }: { sample: Sample; state: TabProps['state']; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const { population } = sample;
  return (
    <li class="sample">
      <header>
        <strong>{population.controlCode}</strong>
        <span class="hint">
          {plural(population.issueKeys.length, 'change')} approved {formatDate(population.from)} to{' '}
          {formatDate(population.to)}
        </span>
      </header>
      <dl>
        <dt>Population hash</dt>
        <dd>
          <code title={sample.populationHash}>{shortHash(sample.populationHash)}</code> in Jira history entry{' '}
          <code>{sample.commitHistoryId}</code>
        </dd>
        <dt>Seed</dt>
        <dd>
          {sample.seed === null ? (
            'Not revealed yet'
          ) : (
            <>
              <code>{sample.seed}</code> {sample.seedSource === 'auditor' ? 'from the auditor' : 'from the next ledger entry'}
            </>
          )}
        </dd>
        {sample.seed !== null && (
          <>
            <dt>Selected</dt>
            <dd>{sample.selectedKeys.join(', ')}</dd>
          </>
        )}
      </dl>
      {sample.seed === null && state.isAdmin && (
        <Button busy={busy !== null} onClick={() => run('reveal', () => call('revealSample', { id: sample.id }).then(onDone))}>
          Reveal sample
        </Button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

export function SamplingTab({ state, version }: TabProps) {
  const { data, error, reload } = useLoad(() => call('samples'), [version]);
  return (
    <>
      {state.isAdmin && (
        <Section
          title="Draw an audit sample"
          hint="First the list of changes is fixed and its hash is written to Jira. Only then does Jira’s next history entry decide the seed, so nobody can pick a convenient sample."
        >
          <CommitForm state={state} onDone={reload} />
        </Section>
      )}
      <Section title="Samples" hint="Every committed sample stays listed, including those that were never revealed.">
        {error && <Notice tone="error">{error}</Notice>}
        {!data && !error && <Loading label="Loading samples" />}
        {data?.length === 0 && <p class="hint">No samples yet.</p>}
        <ul class="samples">
          {data?.map((sample) => (
            <SampleCard key={sample.id} sample={sample} state={state} onDone={reload} />
          ))}
        </ul>
      </Section>
    </>
  );
}
