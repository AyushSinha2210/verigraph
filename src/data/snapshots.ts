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
