import type { Ps, Reason } from './types';

/** One implementer-to-approver pair with the number of changes it covers. */
export interface EdgeCount {
  implementerPs: Ps;
  approverPs: Ps;
  count: number;
}

export interface GraphOptions {
  /** Share of one person's changes that a single approver may sign off before it is flagged. */
  maxApproverShare: number;
  /** Below this many changes a share says nothing, so concentration is not tested. */
  minChangesForShare: number;
}

export interface RingFinding {
  reason: Extract<Reason, 'reciprocal_approvals' | 'approval_cycle' | 'approver_concentration'>;
  actors: Ps[];
  share?: number;
}

export interface GraphAnalysis {
  findings: RingFinding[];
  flagged: Map<string, RingFinding>;
}

export function edgeId(implementerPs: Ps, approverPs: Ps): string {
  return `${implementerPs}>${approverPs}`;
}

type Adjacency = Map<Ps, Map<Ps, number>>;

/** Self-approvals are I1's job, so they are left out of the graph. */
function buildAdjacency(edges: readonly EdgeCount[]): Adjacency {
  const adjacency: Adjacency = new Map();
  for (const { implementerPs, approverPs, count } of edges) {
    if (implementerPs === approverPs) continue;
    const targets = adjacency.get(implementerPs) ?? new Map<Ps, number>();
    targets.set(approverPs, (targets.get(approverPs) ?? 0) + count);
    adjacency.set(implementerPs, targets);
  }
  return adjacency;
}

function findReciprocal(adjacency: Adjacency): RingFinding[] {
  const findings: RingFinding[] = [];
  for (const [a, targets] of adjacency) {
    for (const b of targets.keys()) {
      if (a < b && adjacency.get(b)?.has(a)) findings.push({ reason: 'reciprocal_approvals', actors: [a, b] });
    }
  }
  return findings;
}

/** Starting each cycle at its smallest member reports every triangle once. */
function findTriangles(adjacency: Adjacency): RingFinding[] {
  const findings: RingFinding[] = [];
  for (const [a, targets] of adjacency) {
    for (const b of targets.keys()) {
      if (b < a) continue;
      for (const c of adjacency.get(b)?.keys() ?? []) {
        if (c > a && c !== b && adjacency.get(c)?.has(a)) {
          findings.push({ reason: 'approval_cycle', actors: [a, b, c] });
        }
      }
    }
  }
  return findings;
}

function findConcentration(adjacency: Adjacency, options: GraphOptions): RingFinding[] {
  const findings: RingFinding[] = [];
  for (const [implementer, targets] of adjacency) {
    const total = [...targets.values()].reduce((sum, count) => sum + count, 0);
    if (total < options.minChangesForShare) continue;
    for (const [approver, count] of targets) {
      const share = count / total;
      if (share > options.maxApproverShare) {
        findings.push({ reason: 'approver_concentration', actors: [implementer, approver], share });
      }
    }
  }
  return findings;
}

function edgesOf(finding: RingFinding): string[] {
  const { actors } = finding;
  if (finding.reason === 'approver_concentration') return [edgeId(actors[0]!, actors[1]!)];
  return actors.map((actor, i) => edgeId(actor, actors[(i + 1) % actors.length]!));
}

export function analyzeApprovals(edges: readonly EdgeCount[], options: GraphOptions): GraphAnalysis {
  const adjacency = buildAdjacency(edges);
  const findings = [
    ...findReciprocal(adjacency),
    ...findTriangles(adjacency),
    ...findConcentration(adjacency, options)
  ];
  const flagged = new Map<string, RingFinding>();
  for (const finding of findings) {
    for (const id of edgesOf(finding)) if (!flagged.has(id)) flagged.set(id, finding);
  }
  return { findings, flagged };
}
