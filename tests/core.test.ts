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

  it('matches Node for a large input', () => {
    const data = randomBytes(300_001);
    expect(toHex(sha256(data))).toBe(createHash('sha256').update(data).digest('hex'));
  });

  it('computes the same HMAC as Node for short and long keys', () => {
    for (const keyLength of [1, 63, 64, 65, 200]) {
      const key = randomBytes(keyLength);
      const message = randomBytes(77);
      expect(toHex(hmacSha256(key, message))).toBe(createHmac('sha256', key).update(message).digest('hex'));
    }
  });
});

describe('encoding', () => {
  it('round-trips bytes through hex', () => {
    const data = randomBytes(64);
    expect(fromHex(toHex(data))).toEqual(new Uint8Array(data));
  });

  it('rejects text that is not lowercase hex', () => {
    expect(() => fromHex('zz')).toThrow();
    expect(() => fromHex('abc')).toThrow();
  });
});

describe('canonical JSON', () => {
  it('orders keys and drops undefined members', () => {
    expect(canonicalize({ b: 1, a: [true, null], c: undefined })).toBe('{"a":[true,null],"b":1}');
  });

  it('formats numbers as RFC 8785 requires', () => {
    expect(canonicalize([1e30, 4.5, 2e-3, -0, 333333333.33333329])).toBe('[1e+30,4.5,0.002,0,333333333.3333333]');
  });

  it('sorts keys by UTF-16 code unit', () => {
    expect(canonicalize({ '€': 1, '\r': 2, '1': 3, 'ö': 4 })).toBe('{"\\r":2,"1":3,"ö":4,"€":1}');
  });

  it('refuses numbers JSON cannot hold', () => {
    expect(() => canonicalize({ a: NaN })).toThrow();
  });
});

describe('merkle tree', () => {
  const leaves = (count: number) => Array.from({ length: count }, (_, i) => hashLeaf(`leaf ${i}`));

  it('proves every leaf in trees of 1 to 17 leaves', () => {
    for (let count = 1; count <= 17; count++) {
      const hashes = leaves(count);
      const root = merkleRoot(hashes);
      hashes.forEach((hash, i) => expect(verifyProof(hash, merkleProof(hashes, i), root)).toBe(true));
    }
  });

  it('rejects a proof for another leaf', () => {
    const hashes = leaves(5);
    expect(verifyProof(hashes[1]!, merkleProof(hashes, 0), merkleRoot(hashes))).toBe(false);
  });

  it('gives different roots when the last leaf is repeated', () => {
    const hashes = leaves(3);
    expect(merkleRoot(hashes)).not.toBe(merkleRoot([...hashes, hashes[2]!]));
  });

  it('depends on leaf order', () => {
    const [a, b] = leaves(2) as [string, string];
    expect(merkleRoot([a, b])).not.toBe(merkleRoot([b, a]));
  });

  it('refuses an index outside the tree', () => {
    expect(() => merkleProof(leaves(2), 2)).toThrow(RangeError);
  });
});

describe('snapshot chain', () => {
  const build = (count: number) => {
    let prevHash = GENESIS_HASH;
    return Array.from({ length: count }, (_, i) => {
      const link = {
        seq: i + 1,
        projectKey: 'PAY',
        prevHash,
        merkleRoot: hashLeaf(String(i)),
        createdAt: 1000 + i,
        engineVersion: '1.0.0'
      };
      prevHash = hashLink(link);
      return { ...link, snapshotHash: prevHash };
    });
  };

  it('accepts an intact chain', () => {
    expect(findChainBreak(build(4))).toBeNull();
  });

  it('reports the first changed snapshot', () => {
    const chain = build(4);
    chain[1]!.createdAt++;
    expect(findChainBreak(chain)).toEqual({ seq: 2, reason: 'snapshot_hash_mismatch' });
  });

  it('notices a removed snapshot', () => {
    const chain = build(4);
    chain.splice(1, 1);
    expect(findChainBreak(chain)).toEqual({ seq: 2, reason: 'sequence_gap' });
  });

  it('notices a snapshot that was rewritten with a matching hash', () => {
    const chain = build(3);
    chain[1]!.merkleRoot = hashLeaf('forged');
    chain[1]!.snapshotHash = hashLink(chain[1]!);
    expect(findChainBreak(chain)).toEqual({ seq: 3, reason: 'prev_hash_mismatch' });
  });
});

describe('ledger anchors', () => {
  it('round-trips both kinds of message', () => {
    const head = { kind: 'head', seq: 7, snapshotHash: 'a'.repeat(64), at: 123 } as const;
    const sample = {
      kind: 'sample',
      sampleId: 'ab12',
      populationHash: 'b'.repeat(64),
      seedCommitment: 'next'
    } as const;
    expect(parseAnchor(formatAnchor(head))).toEqual(head);
    expect(parseAnchor(`VeriGraph Audit Ledger ${formatAnchor(sample)}`)).toEqual(sample);
  });

  it('ignores other text', () => {
    expect(parseAnchor('vg1|head|x|short|1')).toBeNull();
  });

  it('compares history IDs beyond the safe integer range', () => {
    expect(compareHistoryIds('9007199254740993', '9007199254740992')).toBe(1);
  });
});

describe('sampling', () => {
  const keys = Array.from({ length: 50 }, (_, i) => `PAY-${i + 1}`);

  it('draws the same sample whatever the input order', () => {
    expect(drawSample([...keys].reverse(), 'seed', 5)).toEqual(drawSample(keys, 'seed', 5));
  });

  it('draws another sample for another seed', () => {
    expect(drawSample(keys, 'seed-1', 5)).not.toEqual(drawSample(keys, 'seed-2', 5));
  });

  it('never repeats an issue', () => {
    expect(new Set(drawSample([...keys, ...keys], 'seed', 50)).size).toBe(50);
  });

  it('hashes the query together with the keys', () => {
    const population = { controlCode: 'C', from: 1, to: 2, includeFixtures: false, issueKeys: keys };
    expect(hashPopulation({ ...population, issueKeys: [...keys].reverse() })).toBe(hashPopulation(population));
    expect(hashPopulation({ ...population, to: 3 })).not.toBe(hashPopulation(population));
  });

  it('sorts keys by code unit and removes duplicates', () => {
    expect(sortKeys(['PAY-2', 'PAY-10', 'PAY-2'])).toEqual(['PAY-10', 'PAY-2']);
  });

  it('reveals with the first entry after the commitment', () => {
    const message = { kind: 'head', seq: 1, snapshotHash: 'a'.repeat(64), at: 1 } as const;
    const entries = ['30', '9', '20', '10'].map((historyId) => ({ historyId, createdAt: 5, message }));
    const reveal = findRevealAnchor(entries, '10')!;
    expect(seedFromAnchor(reveal)).toBe('20:5');
    expect(findRevealAnchor(entries, '30')).toBeNull();
  });
});

describe('pseudonyms', () => {
  it('are stable for one install and differ between installs', () => {
    const one = new Pseudonymiser('a'.repeat(32));
    const two = new Pseudonymiser('b'.repeat(32));
    expect(one.of('acc')).toBe(one.of('acc'));
    expect(one.of('acc')).not.toBe(two.of('acc'));
    expect(one.seen()).toHaveLength(1);
  });

  it('refuse a weak salt', () => {
    expect(() => new Pseudonymiser('short')).toThrow();
  });
});

describe('exports', () => {
  it('stops spreadsheet formulas and quotes separators', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(-5)).toBe('-5');
    expect(toCsv(['a', 'b'], [[1, null]])).toBe('a,b\r\n1,\r\n');
  });

  it('computes the standard CRC-32 check value', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
  });

  it('writes a ZIP whose end record lists every file', () => {
    const zip = createZip({ 'a.txt': 'hello', 'b/ü.txt': 'world' });
    const view = new DataView(zip.buffer, zip.byteOffset);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(zip.length - 12, true)).toBe(2);
    expect(view.getUint32(view.getUint32(zip.length - 6, true), true)).toBe(0x02014b50);
  });
});
