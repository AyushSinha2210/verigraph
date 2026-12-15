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

const noCounts = (): Counts => ({ PASS: 0, FAIL: 0, DRIFT: 0, UNVERIFIED: 0 });

export interface Readiness {
  /** Share of results that passed, or null when there is nothing to score. */
  percent: number | null;
  counts: Counts;
}

export interface ControlRow {
  control: Control;
  scope: ControlScope;
  live: Counts;
  demo: Counts;
}

export interface CoverageRow {
  check: CheckId;
  counts: Counts;
  /** Why this check could not run, most common first. */
  gaps: { reason: Reason; count: number }[];
}

export interface Overview {
  live: Readiness;
  demo: Readiness;
  controls: ControlRow[];
  coverage: { live: CoverageRow[]; demo: CoverageRow[] };
  snapshot: Snapshot | null;
}

/** Unknown results count against the score. Hiding them would overstate how ready a project is. */
export function readiness(groups: readonly OutcomeGroup[]): Readiness {
  const counts = noCounts();
  for (const group of groups) counts[group.result] += group.count;
  const total = counts.PASS + counts.FAIL + counts.DRIFT + counts.UNVERIFIED;
  return { percent: total === 0 ? null : Math.floor((counts.PASS / total) * 100), counts };
}

const CHECK_ORDER: CheckId[] = ['I1', 'I2', 'I3', 'I4', 'I5', 'GATES', 'POLICY_AGE'];

export function coverage(groups: readonly OutcomeGroup[]): CoverageRow[] {
  const rows = new Map<CheckId, { counts: Counts; gaps: Map<Reason, number> }>();
  for (const group of groups) {
    for (const [check, verdict, reason] of group.checks) {
      const row = rows.get(check) ?? { counts: noCounts(), gaps: new Map<Reason, number>() };
      row.counts[verdict] += group.count;
      if (verdict === 'UNVERIFIED' && reason) row.gaps.set(reason, (row.gaps.get(reason) ?? 0) + group.count);
      rows.set(check, row);
    }
  }
  return CHECK_ORDER.flatMap((check) => {
    const row = rows.get(check);
    if (!row) return [];
    const gaps = [...row.gaps].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
    return [{ check, counts: row.counts, gaps }];
  });
}

export async function loadOverview(ctx: Ctx, projectKey: string): Promise<Overview> {
  const [groups, controls, snapshot] = await Promise.all([
    groupOutcomes(ctx.db, projectKey),
    loadControls(ctx.db, projectKey),
    latestSnapshot(ctx.db, projectKey)
  ]);
  const live = groups.filter((group) => !group.isFixture);
  const demo = groups.filter((group) => group.isFixture);
  const countsFor = (lane: OutcomeGroup[], code: string) =>
    readiness(lane.filter((group) => group.controlCode === code)).counts;
  return {
    live: readiness(live),
    demo: readiness(demo),
    controls: controls.map(({ control, scope }) => ({
      control,
      scope,
      live: countsFor(live, control.code),
      demo: countsFor(demo, control.code)
    })),
    coverage: { live: coverage(live), demo: coverage(demo) },
    snapshot
  };
}

export interface GraphEdge extends EdgeCount {
  flag: RingFinding['reason'] | null;
  /** True only when both people's teams are known and they share one. */
  sameTeam: boolean;
}

export interface ApprovalGraph {
  names: Record<string, string>;
  edges: GraphEdge[];
  findings: RingFinding[];
  selfApprovals: EdgeCount[];
}

const DAY = 86_400_000;

/** Demo teams are part of the demo data. Real teams come from the Teamwork Graph cache. */
async function loadTeams(
  ctx: Ctx,
  actors: readonly ActorRow[],
  isFixture: boolean
): Promise<(pseudonym: string) => string[]> {
  if (isFixture) {
    const accounts = new Map(actors.map((actor) => [actor.pseudonym, actor.accountId]));
    return (pseudonym) => demoTeamsOf(accounts.get(pseudonym) ?? '');
  }
  const keys = actors.map((actor) => subject.user(actor.pseudonym));
  const cache = await FactCache.load(ctx.db, keys, ctx.now());
  return (pseudonym) => cache.get<string[]>(subject.user(pseudonym), 'teams').value ?? [];
}

export async function loadApprovalGraph(
  ctx: Ctx,
  projectKey: string,
  settings: ProjectSettings,
  isFixture: boolean
): Promise<ApprovalGraph> {
  const counts = await countEdges(ctx.db, projectKey, isFixture, ctx.now() - settings.windowDays * DAY);
  const { findings, flagged } = analyzeApprovals(counts, settings);
  const actors = await findActors(
    ctx.db,
    counts.flatMap((edge) => [edge.implementerPs, edge.approverPs])
  );
  const teamsOf = await loadTeams(ctx, actors, isFixture);
  return {
    names: await resolveNames(ctx.jira, actors),
    edges: counts
      .filter((edge) => edge.implementerPs !== edge.approverPs)
      .map((edge) => ({
        ...edge,
        flag: flagged.get(edgeId(edge.implementerPs, edge.approverPs))?.reason ?? null,
        sameTeam: teamsOf(edge.implementerPs).some((team) => teamsOf(edge.approverPs).includes(team))
      })),
    findings,
    selfApprovals: counts.filter((edge) => edge.implementerPs === edge.approverPs)
  };
}
