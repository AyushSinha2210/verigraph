import { type AnchorEntry } from './anchor';
import { type Json, canonicalize } from './canonical';
import { type ChainLink, findChainBreak } from './chain';
import { sha256Hex } from './hash';
import { hashLeaf, merkleRoot } from './merkle';
import { type Population, drawSample, findRevealAnchor, hashPopulation, seedFromAnchor } from './sampling';

export interface PackSnapshot extends ChainLink {
  snapshotHash: string;
  anchorRef: string | null;
}

/** A leaf hash, the first snapshot that holds it, and the first one that no longer does. */
export type LeafRange = [leafHash: string, fromSeq: number, toSeq: number | null];

export interface PackSample {
  id: string;
  population: Population;
  populationHash: string;
  commitHistoryId: string | null;
  seed: string | null;
  seedSource: 'next_anchor' | 'auditor';
  size: number;
  selectedKeys: string[];
}
