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

/** An unpaired node moves up unchanged; duplicating it would let two leaf lists share a root. */
function nextLevel(level: Uint8Array[]): Uint8Array[] {
  const next: Uint8Array[] = [];
  for (let i = 0; i < level.length; i += 2) {
    const right = level[i + 1];
    next.push(right ? hashNode(level[i]!, right) : level[i]!);
  }
  return next;
}

export function merkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) return toHex(sha256(new Uint8Array()));
  let level = leafHashes.map(fromHex);
  while (level.length > 1) level = nextLevel(level);
  return toHex(level[0]!);
}

export function merkleProof(leafHashes: readonly string[], index: number): ProofStep[] {
  if (index < 0 || index >= leafHashes.length) throw new RangeError('Leaf index out of range');
  const proof: ProofStep[] = [];
  let level = leafHashes.map(fromHex);
  let position = index;
  while (level.length > 1) {
    const isRight = position % 2 === 1;
    const sibling = level[isRight ? position - 1 : position + 1];
    if (sibling) proof.push({ side: isRight ? 'left' : 'right', hash: toHex(sibling) });
    level = nextLevel(level);
    position = position >> 1;
  }
  return proof;
}

export function verifyProof(leafHash: string, proof: readonly ProofStep[], root: string): boolean {
  let current = fromHex(leafHash);
  for (const step of proof) {
    const sibling = fromHex(step.hash);
    current = step.side === 'left' ? hashNode(sibling, current) : hashNode(current, sibling);
  }
  return toHex(current) === root;
}
