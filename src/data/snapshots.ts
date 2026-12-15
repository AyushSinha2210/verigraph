import type { ChainLink } from '../core/chain';
import type { LeafRange } from '../core/pack';
import { type Db, insertRows, queryIn } from './db';

export interface Snapshot extends ChainLink {
  snapshotHash: string;
  leafCount: number;
  anchorRef: string | null;
}

interface SnapshotRow {
  project_key: string;
  seq: number | string;
  prev_hash: string;
  merkle_root: string;
  snapshot_hash: string;
  created_at: number | string;
  engine_version: string;
  leaf_count: number | string;
  anchor_ref: string | null;
}

function toSnapshot(row: SnapshotRow): Snapshot {
  return {
    projectKey: row.project_key,
    seq: Number(row.seq),
    prevHash: row.prev_hash,
    merkleRoot: row.merkle_root,
    snapshotHash: row.snapshot_hash,
    createdAt: Number(row.created_at),
    engineVersion: row.engine_version,
    leafCount: Number(row.leaf_count),
    anchorRef: row.anchor_ref
  };
}

const COLUMNS =
  'project_key, seq, prev_hash, merkle_root, snapshot_hash, created_at, engine_version, leaf_count, anchor_ref';

export async function latestSnapshot(db: Db, projectKey: string): Promise<Snapshot | null> {
  const rows = await db.query<SnapshotRow>(
    `SELECT ${COLUMNS} FROM snapshots WHERE project_key = ? ORDER BY seq DESC LIMIT 1`,
    [projectKey]
  );
  return rows[0] ? toSnapshot(rows[0]) : null;
}

export async function listSnapshots(db: Db, projectKey: string): Promise<Snapshot[]> {
  const rows = await db.query<SnapshotRow>(
    `SELECT ${COLUMNS} FROM snapshots WHERE project_key = ? ORDER BY seq`,
    [projectKey]
  );
  return rows.map(toSnapshot);
}

export interface LeafSlot {
  issueKey: string;
  controlCode: string;
  leafHash: string;
}

interface SlotRow {
  issue_key: string;
  control_code: string;
  leaf_hash: string;
}

const toSlot = (row: SlotRow): LeafSlot => ({
  issueKey: row.issue_key,
  controlCode: row.control_code,
  leafHash: row.leaf_hash
});

/** The order here is the leaf order in the Merkle tree. */
export async function currentLeaves(db: Db, projectKey: string): Promise<LeafSlot[]> {
  const rows = await db.query<SlotRow>(
    `SELECT issue_key, control_code, leaf_hash FROM evaluations
     WHERE project_key = ? ORDER BY issue_key, control_code`,
    [projectKey]
  );
  return rows.map(toSlot);
}

/** Marks a leaf that is still part of the newest snapshot. */
const OPEN = 2_147_483_647;

async function openLeaves(db: Db, projectKey: string): Promise<LeafSlot[]> {
  const rows = await db.query<SlotRow>(
    `SELECT issue_key, control_code, leaf_hash FROM snapshot_leaves
     WHERE project_key = ? AND to_seq = ? ORDER BY issue_key, control_code`,
    [projectKey, OPEN]
  );
  return rows.map(toSlot);
}

/** Leaf hashes of the newest snapshot, in tree order. */
export async function latestLeafHashes(db: Db, projectKey: string): Promise<string[]> {
  return (await openLeaves(db, projectKey)).map((slot) => slot.leafHash);
}

/** Removes what an interrupted attempt at this sequence number left behind. */
async function rollBack(db: Db, projectKey: string, seq: number): Promise<void> {
  await db.query('DELETE FROM snapshot_leaves WHERE project_key = ? AND from_seq = ?', [projectKey, seq]);
  await db.query('UPDATE snapshot_leaves SET to_seq = ? WHERE project_key = ? AND to_seq = ?', [OPEN, projectKey, seq]);
}

/**
 * Stores only the difference to the previous snapshot: each leaf is one row with the range of
 * snapshots it belongs to. The snapshot row is written last, so it appears only when complete.
 * Callers must hold the project lock.
 */
export async function insertSnapshot(db: Db, snapshot: Snapshot, leaves: readonly LeafSlot[]): Promise<void> {
  const { projectKey, seq } = snapshot;
  await rollBack(db, projectKey, seq);
  const id = (slot: LeafSlot) => `${slot.issueKey}|${slot.controlCode}`;
  const previous = new Map((await openLeaves(db, projectKey)).map((slot) => [id(slot), slot]));
  const added = leaves.filter((slot) => previous.get(id(slot))?.leafHash !== slot.leafHash);
  const current = new Map(leaves.map((slot) => [id(slot), slot.leafHash]));

  const closed = new Map<string, string[]>();
  for (const [key, slot] of previous) {
    if (current.get(key) === slot.leafHash) continue;
    closed.set(slot.controlCode, [...(closed.get(slot.controlCode) ?? []), slot.issueKey]);
  }
  for (const [controlCode, issueKeys] of closed) {
    await queryIn(
      db,
      `UPDATE snapshot_leaves SET to_seq = ?
       WHERE project_key = ? AND to_seq = ? AND control_code = ? AND issue_key IN (?*)`,
      [seq, projectKey, OPEN, controlCode],
      issueKeys
    );
  }
  await insertRows(
    db,
    'snapshot_leaves',
    ['project_key', 'issue_key', 'control_code', 'from_seq', 'to_seq', 'leaf_hash'],
    added.map((slot) => [projectKey, slot.issueKey, slot.controlCode, seq, OPEN, slot.leafHash])
  );
  await insertRows(db, 'snapshots', COLUMNS.split(', '), [
    [
      projectKey,
      seq,
      snapshot.prevHash,
      snapshot.merkleRoot,
      snapshot.snapshotHash,
      snapshot.createdAt,
      snapshot.engineVersion,
      snapshot.leafCount,
      snapshot.anchorRef
    ]
  ]);
}

export async function setAnchorRef(db: Db, projectKey: string, seq: number, anchorRef: string): Promise<void> {
  await db.query('UPDATE snapshots SET anchor_ref = ? WHERE project_key = ? AND seq = ?', [
    anchorRef,
    projectKey,
    seq
  ]);
}

/** Reads in pages because one response may not exceed 4 MiB. */
const PAGE = 10_000;

/** Every leaf with its range of snapshots, in tree order. */
export async function loadLeafRanges(db: Db, projectKey: string): Promise<LeafRange[]> {
  const ranges: LeafRange[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const rows = await db.query<{ leaf_hash: string; from_seq: number | string; to_seq: number | string }>(
      `SELECT leaf_hash, from_seq, to_seq FROM snapshot_leaves
       WHERE project_key = ? ORDER BY issue_key, control_code, from_seq LIMIT ${PAGE} OFFSET ${offset}`,
      [projectKey]
    );
    for (const row of rows) {
      const toSeq = Number(row.to_seq);
      ranges.push([row.leaf_hash, Number(row.from_seq), toSeq === OPEN ? null : toSeq]);
    }
    if (rows.length < PAGE) return ranges;
  }
}
