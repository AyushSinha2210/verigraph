import { Button, Notice } from '../components/ui';
import type { ProjectState } from '../../../../src/api';
import { call } from '../lib/call';
import { useAction } from '../lib/hooks';

export function FirstRun({ state, refresh }: { state: ProjectState; refresh: () => void }) {
  const { busy, error, run } = useAction();
  const start = (seed: boolean) =>
    run(seed ? 'seed' : 'setup', async () => {
      await call('setup', { demo: seed });
      refresh();
    });

  return (
    <main class="first-run">
      <h1>Were your approvals independent?</h1>
      <p>
        VeriGraph reads who approved each change from Jira’s own history. It finds self-approvals, people who approve
        each other’s work, and approvals made by bots, then keeps proof an auditor can check.
      </p>
      {state.isAdmin ? (
        <>
          <div class="actions">
            <Button primary busy={busy === 'seed'} disabled={busy !== null} onClick={() => start(true)}>
              Start with demo data
            </Button>
            <Button busy={busy === 'setup'} disabled={busy !== null} onClick={() => start(false)}>
              Start with my project only
            </Button>
          </div>
          <p class="hint">
            The demo adds 13 tickets to {state.projectKey}. One is a real ticket assigned to you. You can remove them all
            later in Settings.
          </p>
        </>
      ) : (
        <Notice>Ask a project admin to open this page and start VeriGraph.</Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </main>
  );
}
