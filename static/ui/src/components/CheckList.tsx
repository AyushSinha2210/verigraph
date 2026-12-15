import type { PackCheck } from '../../../../src/core/pack';

const NAMES: Record<PackCheck['id'], string> = {
  chain: 'Snapshot chain',
  roots: 'Merkle roots',
  leaves: 'Individual results',
  anchors: 'Jira history',
  samples: 'Audit samples'
};
