import { createHash, createHmac, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { compareHistoryIds, formatAnchor, parseAnchor } from '../src/core/anchor';
import { canonicalize } from '../src/core/canonical';
import { GENESIS_HASH, findChainBreak, hashLink } from '../src/core/chain';
import { csvCell, toCsv } from '../src/core/csv';
import { fromHex, toHex, utf8 } from '../src/core/encoding';
import { hashLeaf, merkleProof, merkleRoot, verifyProof } from '../src/core/merkle';
import { Pseudonymiser } from '../src/core/pseudonym';
import { drawSample, findRevealAnchor, hashPopulation, seedFromAnchor, sortKeys } from '../src/core/sampling';
import { hmacSha256, sha256 } from '../src/core/sha256';
import { crc32, createZip } from '../src/core/zip';

describe('sha256', () => {
  it('matches Node for every length around the block boundaries', () => {
    for (let length = 0; length <= 200; length++) {
      const data = randomBytes(length);
      expect(toHex(sha256(data))).toBe(createHash('sha256').update(data).digest('hex'));
    }
  });
});
