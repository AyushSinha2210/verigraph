import { type AnchorEntry, compareHistoryIds } from './anchor';
import { canonicalize } from './canonical';
import { hmacHex, sha256Hex } from './hash';

export interface Population {
  controlCode: string;
  from: number;
  to: number;
  includeFixtures: boolean;
  issueKeys: string[];
}

/** Sorting by code unit, not locale, keeps the order identical on every machine. */
export function sortKeys(keys: readonly string[]): string[] {
  return [...new Set(keys)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function hashPopulation(population: Population): string {
  return sha256Hex(canonicalize({ ...population, issueKeys: sortKeys(population.issueKeys) }));
}

/** Ranks every issue by HMAC-SHA256(seed, issue key) and keeps the first `size`. */
export function drawSample(issueKeys: readonly string[], seed: string, size: number): string[] {
  return sortKeys(issueKeys)
    .map((key) => ({ key, rank: hmacHex(seed, key) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0))
    .slice(0, size)
    .map((entry) => entry.key);
}

/** Jira assigns both values when the anchor is written, so nobody can choose them in advance. */
export function seedFromAnchor(entry: Pick<AnchorEntry, 'historyId' | 'createdAt'>): string {
  return `${entry.historyId}:${entry.createdAt}`;
}

/** Only the first ledger entry after the commitment counts. Waiting for a nicer one is not possible. */
export function findRevealAnchor(entries: readonly AnchorEntry[], commitHistoryId: string): AnchorEntry | null {
  let best: AnchorEntry | null = null;
  for (const entry of entries) {
    if (compareHistoryIds(entry.historyId, commitHistoryId) <= 0) continue;
    if (!best || compareHistoryIds(entry.historyId, best.historyId) < 0) best = entry;
  }
  return best;
}
