import { useState } from 'preact/hooks';
import { canonicalize } from '../../../../src/core/canonical';
import { hashLeaf, verifyProof } from '../../../../src/core/merkle';
import type { IssueProof, LeafProof } from '../../../../src/services/snapshot';
import { Button, Notice, Table } from '../components/ui';
import { call } from '../lib/call';
import { formatDateTime, plural, shortHash } from '../lib/format';
import { useAction } from '../lib/hooks';

/** Recomputed in this browser from the record itself, so the server's word is not enough to pass. */
export function proofHolds(proof: LeafProof, root: string): boolean {
  return hashLeaf(canonicalize(proof.leaf)) === proof.leafHash && verifyProof(proof.leafHash, proof.proof, root);
}

export function ProofDrawer() {
  const [data, setData] = useState<IssueProof | null>(null);
  const { busy, error, run } = useAction();

  return (
    <details class="drawer">
      <summary>Proof</summary>
      <p class="hint">
        Shows that these results are part of the latest audit snapshot. Your browser repeats the calculation.
      </p>
      <Button busy={busy !== null} onClick={() => run('proof', async () => setData(await call('proof')))}>
        Check the proof
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
      {data && (
        <>
          <p>
            Snapshot {data.snapshot.seq} from {formatDateTime(data.snapshot.createdAt)}, Merkle root{' '}
            <code>{shortHash(data.snapshot.merkleRoot)}</code>
          </p>
          <Table head={['Control', 'Record hash', 'Steps', 'In snapshot']}>
            {data.proofs.map((proof) => (
              <tr>
                <td>{proof.controlCode}</td>
                <td>
                  <code title={proof.leafHash}>{shortHash(proof.leafHash)}</code>
                </td>
                <td>{proof.proof.length}</td>
                <td>{proofHolds(proof, data.snapshot.merkleRoot) ? '✓ Proved' : '✕ Does not match'}</td>
              </tr>
            ))}
          </Table>
          {data.pending.length > 0 && (
            <p class="hint">
              {plural(data.pending.length, 'result')} changed since that snapshot and will be in the next one.
            </p>
          )}
        </>
      )}
    </details>
  );
}
