import type { PackSample } from '../core/pack';
import type { Population } from '../core/sampling';
import { type Db, replaceRows } from './db';

export interface Sample extends PackSample {
  createdAt: number;
}

const COLUMNS = [
  'project_key',
  'id',
  'population_json',
  'population_hash',
  'commit_anchor_ref',
  'seed',
  'seed_source',
  'sample_size',
  'selected_json',
  'created_at'
];

export function saveSample(db: Db, projectKey: string, sample: Sample): Promise<void> {
  return replaceRows(db, 'samples', COLUMNS, [
    [
      projectKey,
      sample.id,
      JSON.stringify(sample.population),
      sample.populationHash,
      sample.commitHistoryId,
      sample.seed,
      sample.seedSource,
      sample.size,
      JSON.stringify(sample.selectedKeys),
      sample.createdAt
    ]
  ]);
}

interface SampleRow {
  id: string;
  population_json: string;
  population_hash: string;
  commit_anchor_ref: string | null;
  seed: string | null;
  seed_source: Sample['seedSource'];
  sample_size: number | string;
  selected_json: string;
  created_at: number | string;
}

/** Returns abandoned samples too. Hiding them would hide an attempt to shop for a good one. */
export async function listSamples(db: Db, projectKey: string): Promise<Sample[]> {
  const rows = await db.query<SampleRow>(
    `SELECT ${COLUMNS.slice(1).join(', ')} FROM samples WHERE project_key = ? ORDER BY created_at DESC`,
    [projectKey]
  );
  return rows.map((row) => ({
    id: row.id,
    population: JSON.parse(row.population_json) as Population,
    populationHash: row.population_hash,
    commitHistoryId: row.commit_anchor_ref,
    seed: row.seed,
    seedSource: row.seed_source,
    size: Number(row.sample_size),
    selectedKeys: JSON.parse(row.selected_json) as string[],
    createdAt: Number(row.created_at)
  }));
}

/** Changes approved inside the date range that the control was evaluated for. */
export async function loadPopulationKeys(
  db: Db,
  projectKey: string,
  query: Omit<Population, 'issueKeys'>
): Promise<string[]> {
  const rows = await db.query<{ issue_key: string }>(
    `SELECT e.issue_key FROM evaluations e
     JOIN change_edges c ON c.project_key = e.project_key AND c.issue_key = e.issue_key
     WHERE e.project_key = ? AND e.control_code = ? AND c.approved_at BETWEEN ? AND ? AND e.is_fixture <= ?
     ORDER BY e.issue_key`,
    [projectKey, query.controlCode, query.from, query.to, query.includeFixtures ? 1 : 0]
  );
  return rows.map((row) => row.issue_key);
}
