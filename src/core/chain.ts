import { sha256Hex } from './hash';

export const GENESIS_HASH = '0'.repeat(64);

export interface ChainLink {
  seq: number;
  projectKey: string;
  prevHash: string;
  merkleRoot: string;
  createdAt: number;
  engineVersion: string;
}

/** Newline-separated so that no two different field lists can produce the same input. */
export function hashLink(link: ChainLink): string {
  return sha256Hex(
    [link.prevHash, link.seq, link.projectKey, link.createdAt, link.merkleRoot, link.engineVersion].join('\n')
  );
}

export interface ChainBreak {
  seq: number;
  reason: 'sequence_gap' | 'prev_hash_mismatch' | 'snapshot_hash_mismatch';
}
