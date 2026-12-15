import { router } from '@forge/bridge';
import { useState } from 'preact/hooks';
import type { PackCheck } from '../../../../src/core/pack';
import { CheckList } from '../components/CheckList';
import { Button, Notice, Section } from '../components/ui';
import { call } from '../lib/call';
import { downloadPack, loadPack } from '../lib/exportPack';
import { useAction } from '../lib/hooks';
import type { TabProps } from './App';

export function EvidenceTab({ state, refresh }: TabProps) {
  const [result, setResult] = useState<{ ok: boolean; checks: PackCheck[] } | null>(null);
  const { busy, error, run } = useAction();
  const verify = async () => setResult(await call('verify'));

  const anchor = async () => {
    await call('anchor');
    await verify();
    refresh();
  };
  const tamper = async () => {
    await call('tamper', { on: !state.tampered });
    await verify();
    refresh();
  };

  return (
    <>
      <Section
        title="Verify the evidence"
        hint="Repeats every hash from the first snapshot to the last and compares them with the fingerprints in Jira’s own history."
        actions={
          <>
            <Button primary busy={busy === 'verify'} disabled={busy !== null} onClick={() => run('verify', verify)}>
              Verify
            </Button>
            {state.isAdmin && (
              <Button busy={busy === 'anchor'} disabled={busy !== null} onClick={() => run('anchor', anchor)}>
                Take snapshot
              </Button>
            )}
          </>
        }
      >
        {error && <Notice tone="error">{error}</Notice>}
        {result && <CheckList {...result} />}
        {state.ledgerIssueKey && (
          <p class="hint">
            Fingerprints are kept in the history of{' '}
            <button
              type="button"
              class="link"
              onClick={() => void router.open(`/browse/${state.ledgerIssueKey}?page=com.atlassian.jira.plugin.system.issuetabpanels:changehistory-tabpanel`)}
            >
              {state.ledgerIssueKey}
            </button>
            . VeriGraph records one every day.
          </p>
        )}
      </Section>
      <Section
        title="Give it to an auditor"
        hint="The download holds the results, the hashes and a verifier that works without Jira or a network connection."
        actions={
          <Button
            busy={busy === 'export'}
            disabled={busy !== null}
            onClick={() => run('export', async () => downloadPack(await loadPack()))}
          >
            Download audit pack
          </Button>
        }
      >
        <p class="hint">People appear only as pseudonyms.</p>
      </Section>
      {state.settings!.tamperDemoEnabled && state.isAdmin && (
        <Section
          title="Tamper demo"
          hint="Changes one demo result from Fail to Pass directly in the database, as someone hiding a problem might."
          actions={
            <Button danger={!state.tampered} busy={busy === 'tamper'} disabled={busy !== null} onClick={() => run('tamper', tamper)}>
              {state.tampered ? 'Undo the change' : 'Alter a demo result'}
            </Button>
          }
        >
          {state.tampered && <Notice tone="error">A demo result is altered right now. Undo it when you are done.</Notice>}
        </Section>
      )}
    </>
  );
}
