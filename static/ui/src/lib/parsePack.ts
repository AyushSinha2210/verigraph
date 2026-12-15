import type { AuditPack } from '../../../../src/core/pack';

/** Checks only the outer shape. Anything wrong inside shows up as a failed check. */
export function parsePack(text: string): AuditPack {
  const pack = JSON.parse(text) as Partial<AuditPack>;
  const lists = [pack.snapshots, pack.leafRanges, pack.anchors, pack.samples];
  if (pack.format !== 'verigraph-pack/1' || !lists.every(Array.isArray) || typeof pack.leaves !== 'object') {
    throw new Error('Not a VeriGraph pack');
  }
  return pack as AuditPack;
}
