import type { Fixture } from '../packs/demo';
import { type Db, queryIn, replaceRows } from './db';

export type SeededKind = 'fixture' | 'live';

/**
 * This registry decides what is a fixture. The issue property is only a visible label:
 * anyone who can edit an issue can set it, so trusting it would let real changes skip the checks.
 */
export function saveFixtures(
  db: Db,
  projectKey: string,
  entries: readonly { issueKey: string; kind: SeededKind; fixture: Fixture | null }[]
): Promise<void> {
  return replaceRows(
    db,
    'fixtures',
    ['project_key', 'issue_key', 'kind', 'fixture_json'],
    entries.map((entry) => [projectKey, entry.issueKey, entry.kind, JSON.stringify(entry.fixture)])
  );
}

export async function loadFixtures(
  db: Db,
  projectKey: string,
  issueKeys: readonly string[]
): Promise<Map<string, Fixture>> {
  const rows = await queryIn<{ issue_key: string; fixture_json: string }>(
    db,
    "SELECT issue_key, fixture_json FROM fixtures WHERE project_key = ? AND kind = 'fixture' AND issue_key IN (?*)",
    [projectKey],
    issueKeys
  );
  return new Map(rows.map((row) => [row.issue_key, JSON.parse(row.fixture_json) as Fixture]));
}
