import { sha256Hex } from '../core/hash';
import { drawSample, findRevealAnchor, hashPopulation, seedFromAnchor, sortKeys } from '../core/sampling';
import { type Sample, listSamples, loadPopulationKeys, saveSample } from '../data/samples';
import { ensureLedger, getLedger, readAnchors, writeAnchor } from '../jira/ledger';
import { type Ctx, UserError } from './context';
import { anchorProject } from './snapshot';

export interface SampleRequest {
  controlCode: string;
  from: number;
  to: number;
  size: number;
  includeFixtures: boolean;
  /** Supplied by the auditor before the population is committed. Null means the next anchor decides. */
  auditorSeed: string | null;
}

function checkRequest(request: SampleRequest): void {
  if (!Number.isInteger(request.size) || request.size < 1 || request.size > 100) {
    throw new UserError('Choose a sample size from 1 to 100.');
  }
  if (!(Number.isFinite(request.from) && Number.isFinite(request.to) && request.from < request.to)) {
    throw new UserError('Choose a start date that is before the end date.');
  }
  if (request.auditorSeed !== null && !/^[\x21-\x7e]{8,128}$/.test(request.auditorSeed)) {
    throw new UserError('An auditor seed needs 8 to 128 letters, digits or symbols, without spaces.');
  }
}

/** Step one: fix the population and record its fingerprint in Jira before any seed exists. */
export async function commitSample(ctx: Ctx, projectKey: string, request: SampleRequest): Promise<Sample> {
  checkRequest(request);
  const { controlCode, from, to, includeFixtures, size, auditorSeed } = request;
  const query = { controlCode, from, to, includeFixtures };
  const issueKeys = sortKeys(await loadPopulationKeys(ctx.db, projectKey, query));
  if (issueKeys.length === 0) throw new UserError('No approved changes match. Try a wider date range.');

  const population = { ...query, issueKeys };
  const populationHash = hashPopulation(population);
  const createdAt = ctx.now();
  const sample: Sample = {
    id: sha256Hex(`${projectKey}|${populationHash}|${createdAt}`).slice(0, 12),
    population,
    populationHash,
    commitHistoryId: null,
    seed: null,
    seedSource: auditorSeed === null ? 'next_anchor' : 'auditor',
    size: Math.min(size, issueKeys.length),
    selectedKeys: [],
    createdAt
  };
  const ledger = await ensureLedger(ctx.db, ctx.jira, projectKey);
  const entry = await writeAnchor(ctx.db, ctx.jira, ledger, {
    kind: 'sample',
    sampleId: sample.id,
    populationHash,
    seedCommitment: auditorSeed === null ? 'next' : sha256Hex(auditorSeed)
  });
  sample.commitHistoryId = entry.historyId;
  if (auditorSeed !== null) {
    sample.seed = auditorSeed;
    sample.selectedKeys = drawSample(issueKeys, auditorSeed, sample.size);
  }
  await saveSample(ctx.db, projectKey, sample);
  return sample;
}

/** Step two: take the seed from the first ledger entry after the commitment and draw. */
export async function revealSample(ctx: Ctx, projectKey: string, sampleId: string): Promise<Sample> {
  const sample = (await listSamples(ctx.db, projectKey)).find((candidate) => candidate.id === sampleId);
  if (!sample?.commitHistoryId) throw new UserError('That sample no longer exists.');
  if (sample.seed !== null) return sample;

  const ledger = await getLedger(ctx.db, projectKey);
  if (!ledger) throw new UserError('The Audit Ledger issue is missing, so this sample cannot be revealed.');
  let reveal = findRevealAnchor(await readAnchors(ctx.jira, ledger), sample.commitHistoryId);
  if (!reveal) {
    await anchorProject(ctx, projectKey);
    reveal = findRevealAnchor(await readAnchors(ctx.jira, ledger), sample.commitHistoryId);
  }
  if (!reveal) throw new UserError('Jira has not recorded the next ledger entry yet. Try again in a minute.');

  sample.seed = seedFromAnchor(reveal);
  sample.selectedKeys = drawSample(sample.population.issueKeys, sample.seed, sample.size);
  await saveSample(ctx.db, projectKey, sample);
  return sample;
}
