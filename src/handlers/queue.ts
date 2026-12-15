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

async function runProjectJob(job: Exclude<Job, { type: 'migrate' }>, installation: string | undefined): Promise<void> {
  const ctx = await createContext(installation);
  const kind: JobState['kind'] = job.type;
  const update = (state: JobState['state'], message: string) =>
    setJob(ctx.db, job.projectKey, { kind, state, at: ctx.now(), message });

  await update('running', '');
  try {
    if (job.type === 'seed') {
      const { liveIssueKey } = await seedDemo(ctx, job.projectKey, job.accountId);
      // The first run starts here too, so the project's own history is checked along with the demo.
      await scanProject(ctx, job.projectKey);
      await update('done', liveIssueKey);
    } else if (job.type === 'unseed') {
      await update('done', `${await removeDemo(ctx, job.projectKey)} demo tickets removed`);
    } else {
      const { scanned } = await scanProject(ctx, job.projectKey);
      if (job.anchor) await anchorProject(ctx, job.projectKey);
      await update('done', `${scanned} changes checked`);
    }
  } catch (error) {
    console.error(`Job ${job.type} failed`, error);
    const isExpected = error instanceof UserError || (error instanceof Error && error.name === 'JiraError');
    await update('failed', isExpected ? (error as Error).message : 'Something went wrong. Try again.');
  }
}

export async function jobConsumer(event: { body: Job }, context: { installContext?: string }): Promise<void> {
  const job = event.body;
  if (job.type === 'migrate') return migrate();
  if (!(await isReady())) throw new Error('The database is not ready yet');
  await runProjectJob(job, context.installContext);
}
