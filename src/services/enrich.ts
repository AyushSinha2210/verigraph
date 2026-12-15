import { Pseudonymiser } from '../core/pseudonym';
import { findActors, registerActors } from '../data/actors';
import { loadControls } from '../data/controls';
import { saveFacts } from '../data/facts';
import type { ProjectSettings } from '../data/settings';
import { implementerOf } from '../engine/checks';
import type { GraphClient } from '../graph/client';
import { fetchGraphFacts } from '../graph/enrich';
import type { Ctx } from './context';
import type { BatchResult } from './evaluate';
import { evaluateKeys } from './scan';

export interface EnrichResult {
  fetched: number;
  statuses: Record<string, number>;
}

/** Keeps one call under Forge's 25 second limit at the graph's pace of a few requests per second. */
export const MAX_ISSUES_PER_CALL = 10;
