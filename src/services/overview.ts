import { type ActorRow, findActors } from '../data/actors';
import { type ControlScope, loadControls } from '../data/controls';
import { countEdges } from '../data/edges';
import { type OutcomeGroup, groupOutcomes } from '../data/evaluations';
import { FactCache, subject } from '../data/facts';
import type { ProjectSettings } from '../data/settings';
import { type Snapshot, latestSnapshot } from '../data/snapshots';
import { type EdgeCount, type RingFinding, analyzeApprovals, edgeId } from '../engine/approvalGraph';
import type { CheckId, Control, Reason, Verdict } from '../engine/types';
import { resolveNames } from '../jira/users';
import { demoTeamsOf } from '../packs/demo';
import type { Ctx } from './context';

export type Counts = Record<Verdict, number>;
