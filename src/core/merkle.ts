import { concatBytes, fromHex, toHex, utf8 } from './encoding';
import { sha256 } from './sha256';

/** Domain separation: a leaf can never be replayed as an inner node, or the reverse. */
const LEAF = new Uint8Array([0]);
const NODE = new Uint8Array([1]);

export interface ProofStep {
  side: 'left' | 'right';
  hash: string;
}

export function hashLeaf(canonicalLeaf: string): string {
  return toHex(sha256(concatBytes(LEAF, utf8(canonicalLeaf))));
}

function hashNode(left: Uint8Array, right: Uint8Array): Uint8Array {
  return sha256(concatBytes(NODE, left, right));
}
