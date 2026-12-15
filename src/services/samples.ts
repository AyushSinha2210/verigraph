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
