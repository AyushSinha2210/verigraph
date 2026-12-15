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
