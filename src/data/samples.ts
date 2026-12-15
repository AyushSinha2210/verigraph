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
