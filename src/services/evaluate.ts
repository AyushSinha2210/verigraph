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

async function buildSubjects(
  ctx: Ctx,
  projectKey: string,
  settings: ProjectSettings,
  bundles: readonly IssueBundle[],
  people: Pseudonymiser,
  pageAris: readonly string[]
): Promise<{ subjects: Subject[]; cache: FactCache }> {
  const fixtures = await loadFixtures(
    ctx.db,
    projectKey,
    bundles.map((bundle) => bundle.issue.key)
  );
  const extracted = bundles.map((original) => {
    const fixture = fixtures.get(original.issue.key) ?? null;
    const bundle = fixture ? applyFixture(original, fixture, settings.approvedStatusNames[0]!) : original;
    const evidence = extractEvidence(bundle.issue, bundle.histories, {
      approvedStatusNames: settings.approvedStatusNames,
      approverFieldId: settings.approverFieldId,
      isFixture: fixture !== null,
      pseudonym: (accountId) => people.of(accountId)
    });
    return { bundle: original, evidence, fixture };
  });
  const keys = extracted.filter((item) => !item.fixture).flatMap((item) => factSubjects(item.evidence));
  const cache = await FactCache.load(ctx.db, [...keys, ...pageAris.map(subject.page)], ctx.now());
  const subjects = extracted.map((item) => ({
    ...item,
    facts: item.fixture ? demoFacts(item.evidence, item.fixture, people) : realFacts(item.evidence, cache),
    deploymentIds: item.fixture
      ? []
      : (cache.get<string[]>(subject.issue(item.evidence.issueId), 'deployments').value ?? [])
  }));
  return { subjects, cache };
}

interface Analyses {
  live: GraphAnalysis;
  demo: GraphAnalysis;
}

/** Demo and real approvals are analysed apart, so made-up rings can never affect a real result. */
async function analyzeProject(ctx: Ctx, projectKey: string, settings: ProjectSettings): Promise<Analyses> {
  const since = ctx.now() - settings.windowDays * DAY;
  const [live, demo] = await Promise.all([
    countEdges(ctx.db, projectKey, false, since),
    countEdges(ctx.db, projectKey, true, since)
  ]);
  return { live: analyzeApprovals(live, settings), demo: analyzeApprovals(demo, settings) };
}

async function affectedIssues(ctx: Ctx, projectKey: string, before: Analyses, after: Analyses): Promise<string[]> {
  const keys = new Set<string>();
  for (const lane of ['live', 'demo'] as const) {
    const ids = new Set([...before[lane].flagged.keys(), ...after[lane].flagged.keys()]);
    for (const id of ids) {
      if (before[lane].flagged.has(id) === after[lane].flagged.has(id)) continue;
      const [implementer, approver] = id.split('>') as [string, string];
      for (const key of await issuesBetween(ctx.db, projectKey, implementer, approver, lane === 'demo')) {
        keys.add(key);
      }
    }
  }
  return [...keys];
}

function applies({ scope }: ScopedControl, evidence: Evidence): boolean {
  return scope.isEnabled && (scope.issueTypes.length === 0 || scope.issueTypes.includes(evidence.issueType));
}

function policyFor({ scope }: ScopedControl, item: Subject, cache: FactCache, people: Pseudonymiser): Policy {
  if (item.fixture) {
    return {
      pageAri: 'demo:policy',
      reviewedAt: item.fixture.policy.reviewedAt,
      custody: fixtureFacts(item.fixture, (id) => people.of(id)).custody
    };
  }
  return {
    pageAri: scope.policyPageAri,
    reviewedAt: scope.policyReviewedAt,
    custody: cache.get(scope.policyPageAri ? subject.page(scope.policyPageAri) : null, 'policy_custody')
  };
}

/**
 * Covers what the result depends on and nothing else. Fetch times are left out on purpose:
 * refreshing the same facts must not create a new record every day.
 */
function hashInputs(scoped: ScopedControl, item: Subject, policy: Policy, evaluation: Evaluation): string {
  const { updatedAt: _updatedAt, ...evidence } = item.evidence;
  const value = <T>(fact: { status: string; value: T }) => ({ status: fact.status, value: fact.value });
  const inputs = {
    engine: ENGINE_VERSION,
    control: scoped.control,
    evidence,
    facts: {
      pullRequests: value(item.facts.pullRequests),
      implementerTeams: value(item.facts.implementerTeams),
      approverTeams: value(item.facts.approverTeams)
    },
    policy: { pageAri: policy.pageAri, reviewedAt: policy.reviewedAt, custody: value(policy.custody) },
    checks: evaluation.checks
  };
  return sha256Hex(canonicalize(inputs as unknown as Json));
}

function toWrite(
  projectKey: string,
  item: Subject,
  evaluation: Evaluation,
  inputsHash: string,
  now: number
): EvaluationWrite {
  const leaf: Leaf = {
    projectKey,
    issueKey: item.evidence.issueKey,
    controlCode: evaluation.controlCode,
    result: evaluation.result,
    checks: evaluation.checks,
    implementer: implementerOf(item.evidence),
    approver: item.evidence.approval?.approverPs ?? null,
    inputsHash,
    engineVersion: ENGINE_VERSION,
    isFixture: item.evidence.isFixture,
    evaluatedAt: now
  };
  const leafJson = canonicalize(leaf as unknown as Json);
  return { leaf, leafJson, leafHash: hashLeaf(leafJson), isDone: item.evidence.isDone };
}

/** Comparing with the stored value saves a write per issue and also repairs a gate someone edited. */
function gateChanged(stored: unknown, gate: GateValue): boolean {
  const current = stored as Partial<GateValue> | null | undefined;
  return (
    current?.result !== gate.result ||
    current.summary !== gate.summary ||
    current.issueUpdated !== gate.issueUpdated ||
    current.engine !== gate.engine
  );
}

async function writeGates(ctx: Ctx, subjects: readonly Subject[], issues: readonly EvaluatedIssue[]): Promise<void> {
  const pending = issues.filter(
    ({ evidence, gate }, i) =>
      !evidence.isFixture && !evidence.isDone && gateChanged(subjects[i]!.bundle.issue.properties?.[GATE_PROPERTY], gate)
  );
  for (let i = 0; i < pending.length; i += 8) {
    await Promise.all(
      pending.slice(i, i + 8).map(({ evidence, gate }) => writeGate(ctx.jira, evidence.issueId, gate))
    );
  }
}

/** Evaluates a set of issues together. Approvals are saved first so that I4 sees the whole project. */
export async function evaluateBatch(
  ctx: Ctx,
  projectKey: string,
  settings: ProjectSettings,
  bundles: readonly IssueBundle[]
): Promise<BatchResult> {
  if (bundles.length === 0) return { issues: [], affectedKeys: [], written: 0 };
  const now = ctx.now();
  const people = new Pseudonymiser(ctx.salt);
  const controls = await loadControls(ctx.db, projectKey);
  const pageAris = controls.flatMap(({ scope }) => (scope.policyPageAri ? [scope.policyPageAri] : []));
  const { subjects, cache } = await buildSubjects(ctx, projectKey, settings, bundles, people, pageAris);

  const before = await analyzeProject(ctx, projectKey, settings);
  await saveEdges(
    ctx.db,
    projectKey,
    subjects.map((item) => ({
      evidence: item.evidence,
      pullRequestIds: item.facts.pullRequests.value?.map((pr) => pr.id) ?? [],
      deploymentIds: item.deploymentIds
    }))
  );
  const after = await analyzeProject(ctx, projectKey, settings);

  const keys = subjects.map((item) => item.evidence.issueKey);
  const stored = await loadInputHashes(ctx.db, projectKey, keys);
  const writes: EvaluationWrite[] = [];
  const obsolete = new Map<string, string[]>();
  const issues: EvaluatedIssue[] = [];

  for (const item of subjects) {
    const { evidence } = item;
    const evaluations: Evaluation[] = [];
    for (const scoped of controls) {
      const { code } = scoped.control;
      const storedHash = stored.get(`${evidence.issueKey}|${code}`);
      if (!applies(scoped, evidence)) {
        if (storedHash) obsolete.set(code, [...(obsolete.get(code) ?? []), evidence.issueKey]);
        continue;
      }
      const policy = policyFor(scoped, item, cache, people);
      const graph = evidence.isFixture ? after.demo : after.live;
      const evaluation = evaluateControl({ control: scoped.control, evidence, facts: item.facts, policy, graph, now });
      evaluations.push(evaluation);
      const inputsHash = hashInputs(scoped, item, policy, evaluation);
      if (storedHash !== inputsHash) writes.push(toWrite(projectKey, item, evaluation, inputsHash, now));
    }
    issues.push({ evidence, evaluations, gate: computeGate(evaluations, evidence.updatedAt, now) });
  }

  await registerActors(ctx.db, people, now);
  await saveEvaluations(ctx.db, writes);
  for (const [code, issueKeys] of obsolete) await deleteResults(ctx.db, projectKey, code, issueKeys);
  await writeGates(ctx, subjects, issues);

  const evaluated = new Set(keys);
  const affectedKeys = (await affectedIssues(ctx, projectKey, before, after)).filter((key) => !evaluated.has(key));
  return { issues, affectedKeys, written: writes.length };
}
