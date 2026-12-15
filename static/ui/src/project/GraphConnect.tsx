import { useState } from 'preact/hooks';
import { Button, Notice } from '../components/ui';
import { call } from '../lib/call';
import { plural } from '../lib/format';
import { useAction } from '../lib/hooks';

const STATUS_TEXT: Record<string, string> = {
  ok: 'found',
  empty: 'empty',
  scope_missing: 'not allowed by an admin',
  consent_missing: 'without consent',
  rate_limited: 'skipped because the graph was busy',
  error: 'failed'
};

/** The graph answers only while a person is present, so this button does what a scheduled scan cannot. */
export function GraphConnect({ onDone }: { onDone: () => void }) {
  const [summary, setSummary] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const connect = async () => {
    setSummary(null);
    const { connected } = await call('connectGraph');
    if (!connected) throw new Error('Teamwork Graph did not answer. Check that it is available on your site.');
    const totals: Record<string, number> = {};
    for (let offset: number | null = 0; offset !== null; ) {
      const page: { next: number | null; fetched: number; statuses: Record<string, number> } = await call(
        'enrichProject',
        { offset }
      );
      for (const [status, count] of Object.entries(page.statuses)) totals[status] = (totals[status] ?? 0) + count;
      offset = page.next;
    }
    const parts = Object.entries(totals).map(([status, count]) => `${count} ${STATUS_TEXT[status] ?? status}`);
    const total = Object.values(totals).reduce((sum, count) => sum + count, 0);
    setSummary(total === 0 ? 'Connected. There are no approved changes to look up yet.' : `${plural(total, 'lookup')}: ${parts.join(', ')}.`);
    onDone();
  };

  return (
    <div class="connect">
      <Button busy={busy !== null} onClick={() => run('connect', connect)}>
        Connect Teamwork Graph
      </Button>
      {summary && <p class="hint">{summary}</p>}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
