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

const INSTRUCTIONS = `VeriGraph audit pack

pack.json    Snapshots, results, ledger entries and samples
results.csv  Results of the latest snapshot
verify.html  Offline verifier

Open verify.html in a browser and choose pack.json. The verifier makes no network requests.
To be independent of this pack, compare the ledger entries with the history of the
Audit Ledger issue in Jira. People appear only as pseudonyms.
`;

/** Joins the index with every page of records, because one response may not exceed 5 MB. */
export async function loadPack(): Promise<AuditPack> {
  const pack = await call('exportIndex');
  for (let offset: number | null = 0; offset !== null; ) {
    const page: { leaves: AuditPack['leaves']; next: number | null } = await call('exportLeaves', { offset });
    Object.assign(pack.leaves, page.leaves);
    offset = page.next;
  }
  return pack;
}
