import { render } from 'preact';
import { useState } from 'preact/hooks';
import { type AuditPack, type PackCheck, verifyPack } from '../../../../src/core/pack';
import { CheckList } from '../components/CheckList';
import { Notice, Table } from '../components/ui';
import { formatDateTime, shortHash } from '../lib/format';
import { parsePack } from '../lib/parsePack';
import '../styles.css';

interface Outcome {
  pack: AuditPack;
  result: { ok: boolean; checks: PackCheck[] };
}

function Verifier() {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setOutcome(null);
    setError(null);
    try {
      const pack = parsePack(await file.text());
      setOutcome({ pack, result: verifyPack(pack) });
    } catch {
      setError('This file cannot be read as a VeriGraph pack. Choose pack.json from the audit pack.');
    }
  };

  return (
    <main class="verifier">
      <h1>VeriGraph offline verifier</h1>
      <p>
        Choose <code>pack.json</code> from the audit pack. Everything is calculated on this computer and nothing is sent
        anywhere.
      </p>
      <label class="file">
        Audit pack
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => void read(event.currentTarget.files?.[0])}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      {outcome && (
        <>
          <p>
            Project {outcome.pack.projectKey}, exported {formatDateTime(outcome.pack.generatedAt)}
          </p>
          <CheckList {...outcome.result} />
          <h2>Compare with Jira</h2>
          <p>
            This pack carries its own copy of the ledger entries. To rule out a forged pack, open{' '}
            <strong>{outcome.pack.ledgerIssueKey ?? 'the Audit Ledger issue'}</strong> in Jira and check that its history
            shows these hashes on these dates.
          </p>
          <Table head={['Snapshot', 'Taken', 'History entry', 'Hash']}>
            {outcome.pack.snapshots.map((snapshot) => (
              <tr>
                <td>{snapshot.seq}</td>
                <td>{formatDateTime(snapshot.createdAt)}</td>
                <td>{snapshot.anchorRef ?? 'Not recorded'}</td>
                <td>
                  <code title={snapshot.snapshotHash}>{shortHash(snapshot.snapshotHash)}</code>
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </main>
  );
}

render(<Verifier />, document.getElementById('app')!);
