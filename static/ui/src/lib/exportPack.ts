import { toCsv } from '../../../../src/core/csv';
import { type AuditPack, leafHashesAt } from '../../../../src/core/pack';
import { createZip } from '../../../../src/core/zip';
import type { Leaf } from '../../../../src/data/evaluations';
import { call } from './call';

/** The CSV covers the latest snapshot only. The JSON file holds every snapshot. */
export function packToCsv(pack: AuditPack): string {
  const latest = pack.snapshots.at(-1);
  const rows = (latest ? leafHashesAt(pack.leafRanges, latest.seq) : []).flatMap((hash) => {
    const leaf = pack.leaves[hash] as unknown as Leaf | undefined;
    if (!leaf) return [];
    const reasons = leaf.checks.flatMap((check) => (check.reason ? [check.reason] : [])).join(' ');
    return [
      [
        leaf.issueKey,
        leaf.controlCode,
        leaf.result,
        reasons,
        leaf.implementer,
        leaf.approver,
        leaf.isFixture,
        new Date(leaf.evaluatedAt).toISOString(),
        hash
      ]
    ];
  });
  const header = ['issue', 'control', 'result', 'reasons', 'implementer', 'approver', 'demo_data', 'evaluated_at', 'record_hash'];
  return toCsv(header, rows);
}
