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
