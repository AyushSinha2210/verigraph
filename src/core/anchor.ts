/** Anchors are short strings written to the Audit Ledger issue, where Jira records them in its history. */
export type AnchorMessage =
  | { kind: 'head'; seq: number; snapshotHash: string; at: number }
  | { kind: 'sample'; sampleId: string; populationHash: string; seedCommitment: string };

export interface AnchorEntry {
  historyId: string;
  createdAt: number;
  message: AnchorMessage;
}

export function formatAnchor(message: AnchorMessage): string {
  return message.kind === 'head'
    ? `vg1|head|${message.seq}|${message.snapshotHash}|${message.at}`
    : `vg1|sample|${message.sampleId}|${message.populationHash}|${message.seedCommitment}`;
}

const HEAD = /vg1\|head\|(\d+)\|([0-9a-f]{64})\|(\d+)/;
const SAMPLE = /vg1\|sample\|([0-9a-z]+)\|([0-9a-f]{64})\|([0-9a-f]{64}|next)/;

/** Matches anywhere in the text because the fallback ledger field also carries a title. */
export function parseAnchor(text: string): AnchorMessage | null {
  const head = HEAD.exec(text);
  if (head) return { kind: 'head', seq: Number(head[1]), snapshotHash: head[2]!, at: Number(head[3]) };
  const sample = SAMPLE.exec(text);
  if (sample) {
    return { kind: 'sample', sampleId: sample[1]!, populationHash: sample[2]!, seedCommitment: sample[3]! };
  }
  return null;
}

/** Jira history IDs increase over time but exceed the safe integer range on some sites. */
export function compareHistoryIds(a: string, b: string): number {
  const x = BigInt(a);
  const y = BigInt(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
