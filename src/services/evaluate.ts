import { type Json, canonicalize } from '../core/canonical';
import { sha256Hex } from '../core/hash';
import { hashLeaf } from '../core/merkle';
import { Pseudonymiser } from '../core/pseudonym';
import { registerActors } from '../data/actors';
import { type ScopedControl, loadControls } from '../data/controls';
import { countEdges, issuesBetween, saveEdges } from '../data/edges';
import { type EvaluationWrite, type Leaf, deleteResults, loadInputHashes, saveEvaluations } from '../data/evaluations';
import { FactCache, subject } from '../data/facts';
import { loadFixtures } from '../data/fixtures';
import type { ProjectSettings } from '../data/settings';
import { type GraphAnalysis, analyzeApprovals } from '../engine/approvalGraph';
import { implementerOf } from '../engine/checks';
import { evaluateControl } from '../engine/evaluate';
import { extractEvidence } from '../engine/extract';
import { GATE_PROPERTY, type GateValue, computeGate } from '../engine/gate';
import { ENGINE_VERSION, type Evaluation, type Evidence, type GraphFacts, type Policy } from '../engine/types';
import { type IssueBundle, writeGate } from '../jira/issues';
import { type Fixture, fixtureFacts } from '../packs/demo';
import type { Ctx } from './context';

const DAY = 86_400_000;

interface Subject {
  bundle: IssueBundle;
  evidence: Evidence;
  fixture: Fixture | null;
  facts: GraphFacts;
  deploymentIds: string[];
}

export interface EvaluatedIssue {
  evidence: Evidence;
  evaluations: Evaluation[];
  gate: GateValue;
}

export interface BatchResult {
  issues: EvaluatedIssue[];
  /** Other changes whose I4 result may have flipped because of this batch. */
  affectedKeys: string[];
  written: number;
}

/** A fixture keeps its real issue's key and type but takes its people and history from the demo data. */
function applyFixture(bundle: IssueBundle, fixture: Fixture, approvedStatus: string): IssueBundle {
  const { issue } = bundle;
  const status = { name: approvedStatus, statusCategory: { key: 'indeterminate' } };
  return {
    issue: { ...issue, fields: { ...issue.fields, ...fixture.fields, status } },
    histories: fixture.histories
  };
}

function factSubjects(evidence: Evidence): string[] {
  const people = [implementerOf(evidence), evidence.approval?.approverPs];
  return [subject.issue(evidence.issueId), ...people.flatMap((ps) => (ps ? [subject.user(ps)] : []))];
}

function realFacts(evidence: Evidence, cache: FactCache): GraphFacts {
  const teamsOf = (ps: string | null | undefined) => cache.get<string[]>(ps ? subject.user(ps) : null, 'teams');
  return {
    pullRequests: cache.get(subject.issue(evidence.issueId), 'pull_requests'),
    implementerTeams: teamsOf(implementerOf(evidence)),
    approverTeams: teamsOf(evidence.approval?.approverPs)
  };
}

function demoFacts(evidence: Evidence, fixture: Fixture, people: Pseudonymiser): GraphFacts {
  const facts = fixtureFacts(fixture, (id) => people.of(id));
  return {
    pullRequests: facts.pullRequests,
    implementerTeams: facts.teamsOf(implementerOf(evidence)),
    approverTeams: facts.teamsOf(evidence.approval?.approverPs ?? null)
  };
}
