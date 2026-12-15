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
