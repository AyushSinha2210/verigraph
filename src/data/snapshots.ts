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
