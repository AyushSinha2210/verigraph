import { Queue } from '@forge/events';
import { migrationRunner } from '@forge/sql';
import { seedControls } from '../data/controls';
import { forgeDb } from '../data/forgeDb';
import { setMeta } from '../data/meta';
import { MIGRATIONS, SCHEMA_VERSION } from '../data/migrations';
import { UserError } from '../services/context';
import { type JobState, scanProject, setJob } from '../services/scan';
import { removeDemo, seedDemo } from '../services/seed';
import { anchorProject } from '../services/snapshot';
import { createContext, isReady } from './runtime';

export type Job =
  | { type: 'migrate' }
  | { type: 'seed'; projectKey: string; accountId: string }
  | { type: 'unseed'; projectKey: string }
  | { type: 'scan'; projectKey: string; anchor: boolean };
