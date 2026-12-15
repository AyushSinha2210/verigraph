import type { AnchorEntry } from '../core/anchor';
import type { Json } from '../core/canonical';
import { GENESIS_HASH, hashLink } from '../core/chain';
import { type ProofStep, merkleProof, merkleRoot } from '../core/merkle';
import { type AuditPack, type LeafRange, type PackCheck, verifyPack } from '../core/pack';
import { loadIssueLeaves, loadLeaves } from '../data/evaluations';
import { withProjectLock } from '../data/lock';
import { listSamples } from '../data/samples';
import {
  type Snapshot,
  currentLeaves,
  insertSnapshot,
  latestLeafHashes,
  latestSnapshot,
  listSnapshots,
  loadLeafRanges,
  setAnchorRef
} from '../data/snapshots';
import { ENGINE_VERSION } from '../engine/types';
import { ensureLedger, getLedger, readAnchors, writeAnchor } from '../jira/ledger';
import { type Ctx, UserError } from './context';

/** Adds a chain link only when a result changed, so quiet days cost no storage. */
export function takeSnapshot(ctx: Ctx, projectKey: string): Promise<Snapshot> {
  return withProjectLock(ctx.db, projectKey, ctx.now(), async () => {
    const previous = await latestSnapshot(ctx.db, projectKey);
    const leaves = await currentLeaves(ctx.db, projectKey);
    const root = merkleRoot(leaves.map((slot) => slot.leafHash));
    if (previous?.merkleRoot === root) return previous;

    const link = {
      seq: (previous?.seq ?? 0) + 1,
      projectKey,
      prevHash: previous?.snapshotHash ?? GENESIS_HASH,
      merkleRoot: root,
      createdAt: ctx.now(),
      engineVersion: ENGINE_VERSION
    };
    const snapshot = { ...link, snapshotHash: hashLink(link), leafCount: leaves.length, anchorRef: null };
    await insertSnapshot(ctx.db, snapshot, leaves);
    return snapshot;
  });
}

/**
 * Writes the chain head to the ledger. This also runs when nothing changed, because each entry
 * shows the chain was intact at that moment and can reveal the seed of a waiting sample.
 */
export async function anchorProject(
  ctx: Ctx,
  projectKey: string
): Promise<{ snapshot: Snapshot; entry: AnchorEntry }> {
  const snapshot = await takeSnapshot(ctx, projectKey);
  const ledger = await ensureLedger(ctx.db, ctx.jira, projectKey);
  const entry = await writeAnchor(ctx.db, ctx.jira, ledger, {
    kind: 'head',
    seq: snapshot.seq,
    snapshotHash: snapshot.snapshotHash,
    at: ctx.now()
  });
  // The first anchor is the strongest evidence of age, so later ones never replace it.
  if (!snapshot.anchorRef) await setAnchorRef(ctx.db, projectKey, snapshot.seq, entry.historyId);
  return { snapshot: { ...snapshot, anchorRef: snapshot.anchorRef ?? entry.historyId }, entry };
}

/** Everything except the result records, which are large and can be fetched in pages. */
export async function buildPackIndex(ctx: Ctx, projectKey: string): Promise<AuditPack> {
  const [snapshots, leafRanges, samples, ledger] = await Promise.all([
    listSnapshots(ctx.db, projectKey),
    loadLeafRanges(ctx.db, projectKey),
    listSamples(ctx.db, projectKey),
    getLedger(ctx.db, projectKey)
  ]);
  return {
    format: 'verigraph-pack/1',
    projectKey,
    generatedAt: ctx.now(),
    ledgerIssueKey: ledger?.issueKey ?? null,
    snapshots: snapshots.map(({ leafCount: _leafCount, ...snapshot }) => snapshot),
    leafRanges,
    leaves: {},
    anchors: ledger ? await readAnchors(ctx.jira, ledger) : [],
    samples: samples.map(({ createdAt: _createdAt, ...sample }) => sample)
  };
}

async function leavesFor(ctx: Ctx, ranges: readonly LeafRange[]): Promise<Record<string, Json>> {
  const stored = await loadLeaves(
    ctx.db,
    ranges.map(([hash]) => hash)
  );
  return Object.fromEntries([...stored].map(([hash, json]) => [hash, JSON.parse(json) as Json]));
}

/** Keeps one page of records well under Forge's 5 MB response limit. */
const LEAVES_PER_PAGE = 2500;

export async function packLeaves(
  ctx: Ctx,
  projectKey: string,
  offset: number
): Promise<{ leaves: Record<string, Json>; next: number | null }> {
  const ranges = await loadLeafRanges(ctx.db, projectKey);
  const next = offset + LEAVES_PER_PAGE;
  return { leaves: await leavesFor(ctx, ranges.slice(offset, next)), next: next < ranges.length ? next : null };
}

export async function buildPack(ctx: Ctx, projectKey: string): Promise<AuditPack> {
  const index = await buildPackIndex(ctx, projectKey);
  return { ...index, leaves: await leavesFor(ctx, index.leafRanges) };
}

/** A deleted ledger makes verification fail. Losing the outside witness must never look like success. */
export async function verifyProject(ctx: Ctx, projectKey: string): Promise<{ ok: boolean; checks: PackCheck[] }> {
  try {
    return verifyPack(await buildPack(ctx, projectKey));
  } catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 404) {
      return {
        ok: false,
        checks: [{ id: 'anchors', ok: false, detail: 'The Audit Ledger issue was deleted from Jira.' }]
      };
    }
    throw error;
  }
}

export interface LeafProof {
  controlCode: string;
  leafHash: string;
  leaf: Json;
  proof: ProofStep[];
}

export interface IssueProof {
  snapshot: Snapshot;
  proofs: LeafProof[];
  /** Results newer than the last snapshot, which therefore have no proof yet. */
  pending: string[];
}

export async function proveIssue(ctx: Ctx, projectKey: string, issueKey: string): Promise<IssueProof> {
  const snapshot = await latestSnapshot(ctx.db, projectKey);
  if (!snapshot) throw new UserError('There is no snapshot yet. Take one from the VeriGraph project page.');
  const hashes = await latestLeafHashes(ctx.db, projectKey);
  const position = new Map(hashes.map((hash, index) => [hash, index]));
  const proofs: LeafProof[] = [];
  const pending: string[] = [];
  for (const { leaf, leafHash } of await loadIssueLeaves(ctx.db, projectKey, issueKey)) {
    const index = position.get(leafHash);
    if (index === undefined) pending.push(leaf.controlCode);
    else {
      proofs.push({
        controlCode: leaf.controlCode,
        leafHash,
        leaf: leaf as unknown as Json,
        proof: merkleProof(hashes, index)
      });
    }
  }
  return { snapshot, proofs, pending };
}
