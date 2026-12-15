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

/** Everything an auditor needs to repeat VeriGraph's checks without access to Jira. */
export interface AuditPack {
  format: 'verigraph-pack/1';
  projectKey: string;
  generatedAt: number;
  ledgerIssueKey: string | null;
  snapshots: PackSnapshot[];
  /** In tree order, so the leaves of any snapshot can be rebuilt without storing a list for each. */
  leafRanges: LeafRange[];
  leaves: Record<string, Json>;
  anchors: AnchorEntry[];
  samples: PackSample[];
}

export interface PackCheck {
  id: 'chain' | 'roots' | 'leaves' | 'anchors' | 'samples';
  ok: boolean;
  detail: string;
}

export function leafHashesAt(ranges: readonly LeafRange[], seq: number): string[] {
  return ranges.filter(([, from, to]) => from <= seq && (to === null || to > seq)).map(([hash]) => hash);
}

const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

function checkChain(pack: AuditPack): PackCheck {
  const broken = findChainBreak(pack.snapshots);
  return {
    id: 'chain',
    ok: !broken,
    detail: broken
      ? `Snapshot ${broken.seq} breaks the chain (${broken.reason}).`
      : `${countOf(pack.snapshots.length, 'snapshot link')} recomputed.`
  };
}

function checkRoots(pack: AuditPack): PackCheck {
  const broken = pack.snapshots.find((s) => merkleRoot(leafHashesAt(pack.leafRanges, s.seq)) !== s.merkleRoot);
  return {
    id: 'roots',
    ok: !broken,
    detail: broken ? `Snapshot ${broken.seq} has a different Merkle root.` : 'Every Merkle root recomputed.'
  };
}

function checkLeaves(pack: AuditPack): PackCheck {
  const entries = Object.entries(pack.leaves);
  const altered = entries.find(([hash, leaf]) => hashLeaf(canonicalize(leaf)) !== hash);
  if (altered) {
    const leaf = altered[1] as { issueKey?: string; controlCode?: string };
    return {
      id: 'leaves',
      ok: false,
      detail: `The result for ${leaf.issueKey ?? 'an issue'} (${leaf.controlCode ?? 'unknown control'}) was altered.`
    };
  }
  const missing = pack.leafRanges.some(([hash]) => !(hash in pack.leaves));
  return {
    id: 'leaves',
    ok: !missing,
    detail: missing ? 'Some results named in a snapshot are missing.' : `${countOf(entries.length, 'result')} compared with the stored hashes.`
  };
}

function checkAnchors(pack: AuditPack): PackCheck {
  const byId = new Map(pack.anchors.map((entry) => [entry.historyId, entry.message]));
  let anchored = 0;
  for (const snapshot of pack.snapshots) {
    if (!snapshot.anchorRef) continue;
    const message = byId.get(snapshot.anchorRef);
    const matches =
      message?.kind === 'head' && message.seq === snapshot.seq && message.snapshotHash === snapshot.snapshotHash;
    if (!matches) {
      return { id: 'anchors', ok: false, detail: `Snapshot ${snapshot.seq} does not match its Jira history entry.` };
    }
    anchored++;
  }
  // An unanchored chain is self-consistent but proves nothing to an outsider, so it does not pass.
  const ok = anchored > 0 || pack.snapshots.length === 0;
  return {
    id: 'anchors',
    ok,
    detail: ok ? `${anchored} of ${countOf(pack.snapshots.length, 'snapshot')} found unchanged in Jira history.` : 'No snapshot is anchored yet.'
  };
}

function sampleProblem(sample: PackSample, anchors: readonly AnchorEntry[]): string | null {
  if (hashPopulation(sample.population) !== sample.populationHash) return 'the population changed';
  const commit = anchors.find(
    (entry) => entry.message.kind === 'sample' && entry.message.sampleId === sample.id
  );
  if (!commit || commit.historyId !== sample.commitHistoryId) return 'the commitment is not in Jira history';
  if (commit.message.kind !== 'sample' || commit.message.populationHash !== sample.populationHash) {
    return 'the commitment names another population';
  }
  if (sample.seed === null) return null;
  if (sample.seedSource === 'auditor') {
    if (sha256Hex(sample.seed) !== commit.message.seedCommitment) return 'the auditor seed was replaced';
  } else {
    const reveal = findRevealAnchor(anchors, commit.historyId);
    if (!reveal || seedFromAnchor(reveal) !== sample.seed) return 'the seed is not the next ledger entry';
  }
  const expected = drawSample(sample.population.issueKeys, sample.seed, sample.size);
  return expected.join() === sample.selectedKeys.join() ? null : 'the selected issues differ';
}

function checkSamples(pack: AuditPack): PackCheck {
  for (const sample of pack.samples) {
    const problem = sampleProblem(sample, pack.anchors);
    if (problem) return { id: 'samples', ok: false, detail: `Sample ${sample.id}: ${problem}.` };
  }
  return { id: 'samples', ok: true, detail: `${countOf(pack.samples.length, 'sample')} drawn again with the same outcome.` };
}

/** Shared by the Verify button and the offline verifier, so both always reach the same answer. */
export function verifyPack(pack: AuditPack): { ok: boolean; checks: PackCheck[] } {
  const checks = [checkChain(pack), checkRoots(pack), checkLeaves(pack), checkAnchors(pack), checkSamples(pack)];
  return { ok: checks.every((check) => check.ok), checks };
}
