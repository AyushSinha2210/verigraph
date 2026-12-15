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
