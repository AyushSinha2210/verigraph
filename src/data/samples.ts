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
