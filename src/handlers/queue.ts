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

const queue = new Queue<Job>({ key: 'verigraph-jobs' });

/** One job at a time per project. Two scans writing the same chain could only get in each other's way. */
export async function enqueue(jobs: Job[]): Promise<void> {
  for (let i = 0; i < jobs.length; i += 50) {
    await queue.push(
      jobs.slice(i, i + 50).map((body) => ({
        body,
        concurrency: { key: 'projectKey' in body ? `project-${body.projectKey}` : 'migrate', limit: 1 }
      }))
    );
  }
}

async function migrate(): Promise<void> {
  for (const [name, ddl] of MIGRATIONS) migrationRunner.enqueue(name, ddl);
  await migrationRunner.run();
  await seedControls(forgeDb);
  await setMeta(forgeDb, 'schema', SCHEMA_VERSION);
}
