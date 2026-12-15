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

export async function downloadPack(pack: AuditPack): Promise<void> {
  const response = await fetch('./verify.html');
  if (!response.ok) throw new Error('The offline verifier could not be loaded. Reload the page and try again.');
  const zip = createZip({
    'pack.json': JSON.stringify(pack, null, 2),
    'results.csv': packToCsv(pack),
    'verify.html': await response.text(),
    'README.txt': INSTRUCTIONS
  });
  const url = URL.createObjectURL(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `verigraph-${pack.projectKey}-${new Date(pack.generatedAt).toISOString().slice(0, 10)}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
