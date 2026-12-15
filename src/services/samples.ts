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
