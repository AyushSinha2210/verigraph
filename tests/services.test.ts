import { beforeEach, describe, expect, it } from 'vitest';
import { Pseudonymiser } from '../src/core/pseudonym';
import { leafHashesAt, verifyPack } from '../src/core/pack';
import { findActors, listReportableActors } from '../src/data/actors';
import { saveScope, toPageAri } from '../src/data/controls';
import { forgetIssues, groupOutcomes, listFailing, loadIssueLeaves } from '../src/data/evaluations';
import { FACT_TTL_MS, saveFacts, subject } from '../src/data/facts';
import { listSeeded } from '../src/data/fixtures';
import { listSamples } from '../src/data/samples';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/data/settings';
import { latestSnapshot, listSnapshots } from '../src/data/snapshots';
import { GATE_PROPERTY, type GateValue } from '../src/engine/gate';
import { getLedger, readAnchors } from '../src/jira/ledger';
import { detectApprovedStatuses } from '../src/jira/project';
import { loadApprovalGraph, loadOverview } from '../src/services/overview';
import { reportPersonalData } from '../src/services/privacy';
import { commitSample, revealSample } from '../src/services/samples';
import { evaluateKeys, scanProject } from '../src/services/scan';
import { removeDemo, seedDemo } from '../src/services/seed';
import {
  anchorProject,
  buildPack,
  buildPackIndex,
  packLeaves,
  proveIssue,
  takeSnapshot,
  verifyProject
} from '../src/services/snapshot';
import { tamperDemo, undoTamper } from '../src/services/tamper';
import { viewIssue } from '../src/services/issueView';
import { APP, DAY, NOW, PROJECT, type TestContext, createTestContext, person } from './support';

let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext();
});

/** Creates a change that one person implemented and another approved. */
function approvedChange(implementer: string, approver: string, fields: Record<string, unknown> = {}): string {
  const issue = ctx.jira.create({ assignee: person(implementer), description: 'Why and how', ...fields });
  ctx.jira.move(issue.key, 'Approved', person(approver));
  return issue.key;
}

const evaluate = (...keys: string[]) => evaluateKeys(ctx, PROJECT, ctx.settings, keys);
const gateOf = (key: string) => ctx.jira.find(key).properties[GATE_PROPERTY] as GateValue;

async function resultOf(issueKey: string, controlCode: string) {
  const leaves = await loadIssueLeaves(ctx.db, PROJECT, issueKey);
  return leaves.find(({ leaf }) => leaf.controlCode === controlCode)?.leaf;
}

describe('evaluating real issues', () => {
  it('fails a self-approval read from the changelog and shuts the gate', async () => {
    const key = approvedChange('ana', 'ana');
    await evaluate(key);
    expect((await resultOf(key, 'CC8.1-APPROVAL'))?.result).toBe('FAIL');
    expect(gateOf(key)).toMatchObject({ result: 'FAIL', summary: 'the approver also did the work' });
  });

  it('opens the gate for an independent approval with evidence attached', async () => {
    const key = approvedChange('ana', 'ben', { attachment: [{}] });
    await evaluate(key);
    expect(gateOf(key).result).toBe('PASS');
    expect(gateOf(key).issueUpdated).toBe(Date.parse(ctx.jira.find(key).fields.updated as string));
  });

  it('keeps account IDs out of stored results and out of the issue property', async () => {
    const key = approvedChange('ana', 'ben');
    await evaluate(key);
    const stored = JSON.stringify([await loadIssueLeaves(ctx.db, PROJECT, key), gateOf(key)]);
    expect(stored).not.toContain('acc-');
  });

  it('writes nothing when nothing changed', async () => {
    const key = approvedChange('ana', 'ben');
    expect((await evaluate(key)).written).toBe(8);
    const gateWrites = () => ctx.jira.calls.filter((call) => call.includes('/properties/')).length;
    const before = gateWrites();
    ctx.jira.clock += DAY;
    expect((await evaluate(key)).written).toBe(0);
    expect(gateWrites()).toBe(before);
  });

  it('repairs a gate property that someone edited by hand', async () => {
    const key = approvedChange('ana', 'ana');
    await evaluate(key);
    ctx.jira.find(key).properties[GATE_PROPERTY] = { ...gateOf(key), result: 'PASS' };
    await evaluate(key);
    expect(gateOf(key).result).toBe('FAIL');
  });

  it('looks up account types that the changelog leaves out', async () => {
    const issue = ctx.jira.create({ assignee: person('ana') });
    ctx.jira.move(issue.key, 'Approved', { accountId: 'acc-ben' });
    await evaluate(issue.key);
    expect((await resultOf(issue.key, 'CC8.1-APPROVAL'))?.result).toBe('PASS');
  });

  it('updates earlier changes when a later one completes a reciprocal pair', async () => {
    const first = approvedChange('ana', 'ben');
    await evaluate(first);
    expect((await resultOf(first, 'A.5.3-RINGS'))?.result).toBe('PASS');
    await evaluate(approvedChange('ben', 'ana'));
    expect((await resultOf(first, 'A.5.3-RINGS'))?.result).toBe('FAIL');
  });

  it('clears the ring again when one approval is withdrawn', async () => {
    const first = approvedChange('ana', 'ben');
    const second = approvedChange('ben', 'ana');
    await evaluate(first, second);
    ctx.jira.move(second, 'To Do', person('ana'));
    await evaluate(second);
    expect((await resultOf(first, 'A.5.3-RINGS'))?.result).toBe('PASS');
  });

  it('ignores a forged fixture label on a real issue', async () => {
    const key = approvedChange('ana', 'ana');
    ctx.jira.find(key).properties['verigraph.fixture'] = { demo: true };
    await evaluate(key);
    expect(await resultOf(key, 'CC8.1-APPROVAL')).toMatchObject({ isFixture: false, result: 'FAIL' });
  });

  it('drops results when a control is switched off', async () => {
    const key = approvedChange('ana', 'ben');
    await evaluate(key);
    await saveScope(ctx.db, PROJECT, {
      controlCode: 'A.5.3-TEAMS',
      isEnabled: false,
      issueTypes: [],
      policyPageAri: null,
      policyReviewedAt: null
    });
    await evaluate(key);
    expect(await resultOf(key, 'A.5.3-TEAMS')).toBeUndefined();
  });
});

describe('graph facts', () => {
  const teams = (name: string, value: string[]) => ({
    subjectKey: subject.user(new Pseudonymiser(ctx.salt).of(`acc-${name}`)),
    factType: 'teams' as const,
    status: 'ok' as const,
    value
  });

  it('turn an unverified team check into a failure, and expire after a day', async () => {
    const key = approvedChange('ana', 'ben');
    await evaluate(key);
    expect(await resultOf(key, 'A.5.3-TEAMS')).toMatchObject({ result: 'UNVERIFIED' });

    await saveFacts(ctx.db, [teams('ana', ['t1']), teams('ben', ['t1'])], 'p_viewer', ctx.now());
    await evaluate(key);
    expect((await resultOf(key, 'A.5.3-TEAMS'))?.result).toBe('FAIL');

    ctx.jira.clock += FACT_TTL_MS + 1;
    await evaluate(key);
    expect((await resultOf(key, 'A.5.3-TEAMS'))?.checks[0]?.reason).toBe('graph_expired');
  });
});

describe('scanning', () => {
  it('skips the ledger issue and forgets deleted issues', async () => {
    const kept = approvedChange('ana', 'ben');
    const deleted = approvedChange('cat', 'dan');
    await scanProject(ctx, PROJECT);
    await anchorProject(ctx, PROJECT);
    ctx.jira.issues.delete(deleted);
    expect((await scanProject(ctx, PROJECT)).scanned).toBe(1);
    expect(await loadIssueLeaves(ctx.db, PROJECT, deleted)).toEqual([]);
    expect(await loadIssueLeaves(ctx.db, PROJECT, kept)).toHaveLength(8);
  });

  it('does nothing in a project that never set VeriGraph up', async () => {
    expect(await scanProject(ctx, 'OTHER')).toEqual({ scanned: 0, written: 0 });
    expect(ctx.jira.calls).toEqual([]);
  });
});

describe('demo data', () => {
  it('produces every headline finding through the normal engine', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    const reasons = new Set((await listFailing(ctx.db, PROJECT, 100)).flatMap((item) => item.reasons));
    for (const reason of [
      'approver_is_implementer',
      'reciprocal_approvals',
      'approver_concentration',
      'missing_evidence',
      'policy_stale',
      'same_team'
    ]) {
      expect(reasons).toContain(reason);
    }
    const groups = await groupOutcomes(ctx.db, PROJECT);
    expect(groups.some((group) => group.checks.some(([, , reason]) => reason === 'non_human_actor'))).toBe(true);
  });

  it('gives the same results every time it is seeded', async () => {
    const summary = async () =>
      (await groupOutcomes(ctx.db, PROJECT)).map((g) => `${g.controlCode} ${g.result} ${g.count}`).sort();
    await seedDemo(ctx, PROJECT, 'acc-me');
    const first = await summary();
    expect(await removeDemo(ctx, PROJECT)).toBe(13);
    expect(await summary()).toEqual([]);
    await seedDemo(ctx, PROJECT, 'acc-me');
    expect(await summary()).toEqual(first);
  });

  it('seeds only once', async () => {
    const { liveIssueKey } = await seedDemo(ctx, PROJECT, 'acc-me');
    const count = ctx.jira.issues.size;
    expect(await seedDemo(ctx, PROJECT, 'acc-me')).toEqual({ liveIssueKey });
    expect(ctx.jira.issues.size).toBe(count);
  });

  it('never mixes demo data into the real score', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    const overview = await loadOverview(ctx, PROJECT);
    expect(overview.live.percent).toBeNull();
    expect(overview.demo.percent).toBeGreaterThan(0);
  });

  it('catches the live ticket when its owner approves it', async () => {
    const { liveIssueKey } = await seedDemo(ctx, PROJECT, 'acc-me');
    const assignee = ctx.jira.find(liveIssueKey).fields.assignee;
    expect(assignee).toEqual({ accountId: 'acc-me' });
    ctx.jira.move(liveIssueKey, 'Approved', person('me'));
    const view = await viewIssue(ctx, PROJECT, liveIssueKey, ctx.settings);
    expect(view).toMatchObject({ isFixture: false, isLiveTicket: true, gate: { result: 'FAIL' } });
  });

  it('marks exactly the demo tickets', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    const seeded = await listSeeded(ctx.db, PROJECT);
    expect(seeded.filter((entry) => entry.kind === 'fixture')).toHaveLength(12);
    expect(seeded.filter((entry) => entry.kind === 'live')).toHaveLength(1);
  });
});

describe('approval graph view', () => {
  it('names people, flags ring edges and lists self-approvals apart', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    const graph = await loadApprovalGraph(ctx, PROJECT, ctx.settings, true);
    expect(Object.values(graph.names)).toContain('Jonas Lindqvist');
    expect(graph.edges.filter((edge) => edge.flag === 'reciprocal_approvals')).toHaveLength(2);
    expect(graph.edges.filter((edge) => edge.flag === 'approver_concentration')).toHaveLength(1);
    expect(graph.selfApprovals).toHaveLength(1);
    expect(graph.edges.filter((edge) => edge.sameTeam)).toHaveLength(1);
  });
});

describe('snapshots and verification', () => {
  it('anchors each snapshot in Jira history and verifies', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    const { snapshot } = await anchorProject(ctx, PROJECT);
    expect(snapshot).toMatchObject({ seq: 1, leafCount: 8 });
    expect((await latestSnapshot(ctx.db, PROJECT))?.anchorRef).toBe(snapshot.anchorRef);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);
  });

  it('adds a snapshot only when results changed but always adds a ledger entry', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    await anchorProject(ctx, PROJECT);
    await anchorProject(ctx, PROJECT);
    expect(await listSnapshots(ctx.db, PROJECT)).toHaveLength(1);
    const ledger = (await getLedger(ctx.db, PROJECT))!;
    expect(await readAnchors(ctx.jira, ledger)).toHaveLength(2);
    await evaluate(approvedChange('cat', 'dan'));
    await anchorProject(ctx, PROJECT);
    expect(await listSnapshots(ctx.db, PROJECT)).toHaveLength(2);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);
  });

  it('lets only one of two writers take a sequence number', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    const results = await Promise.allSettled([takeSnapshot(ctx, PROJECT), takeSnapshot(ctx, PROJECT)]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await listSnapshots(ctx.db, PROJECT)).toHaveLength(1);
  });

  it('falls back to the ledger summary when the custom field is unavailable', async () => {
    ctx.jira.ledgerFieldWorks = false;
    await evaluate(approvedChange('ana', 'ben'));
    await anchorProject(ctx, PROJECT);
    expect(ctx.jira.calls).not.toContain('PUT /rest/api/3/app/field/customfield_1/value');
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);
  });

  it('ignores anchors typed by a person', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    await anchorProject(ctx, PROJECT);
    const ledger = (await getLedger(ctx.db, PROJECT))!;
    const fake = `vg1|head|1|${'0'.repeat(64)}|1`;
    ctx.jira.record(ledger.issueKey, person('mallory'), [{ field: 'summary', fromString: '', toString: fake }]);
    expect(await readAnchors(ctx.jira, ledger)).toHaveLength(1);
  });

  it('catches a chain that was rewritten in the database', async () => {
    await evaluate(approvedChange('ana', 'ana'));
    await anchorProject(ctx, PROJECT);
    await ctx.db.query('UPDATE snapshots SET snapshot_hash = ? WHERE seq = 1', ['f'.repeat(64)]);
    const { ok, checks } = await verifyProject(ctx, PROJECT);
    expect(ok).toBe(false);
    expect(checks.filter((check) => !check.ok).map((check) => check.id)).toEqual(['chain', 'anchors']);
  });

  it('fails when the ledger issue was deleted', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    await anchorProject(ctx, PROJECT);
    ctx.jira.issues.delete((await getLedger(ctx.db, PROJECT))!.issueKey);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(false);
  });

  it('does not call an unanchored chain verified', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    await takeSnapshot(ctx, PROJECT);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(false);
  });

  it('proves each result of an issue and reports newer ones as pending', async () => {
    const key = approvedChange('ana', 'ben');
    await evaluate(key);
    await anchorProject(ctx, PROJECT);
    expect(await proveIssue(ctx, PROJECT, key)).toMatchObject({ pending: [] });
    ctx.jira.assign(key, person('ben'), person('ana'));
    await evaluate(key);
    const { proofs, pending } = await proveIssue(ctx, PROJECT, key);
    expect(pending).toContain('CC8.1-APPROVAL');
    expect(proofs.length + pending.length).toBe(8);
  });
});

describe('snapshot storage', () => {
  const rowCount = async () => (await ctx.db.query('SELECT leaf_hash FROM snapshot_leaves')).length;

  it('adds rows only for results that changed', async () => {
    const first = approvedChange('ana', 'ben');
    await evaluate(first, approvedChange('cat', 'dan'));
    await takeSnapshot(ctx, PROJECT);
    expect(await rowCount()).toBe(16);
    ctx.jira.find(first).fields.attachment = [{}];
    await evaluate(first);
    const changed = (await proveIssue(ctx, PROJECT, first)).pending.length;
    await takeSnapshot(ctx, PROJECT);
    expect(await rowCount()).toBe(16 + changed);
  });

  it('still rebuilds every earlier snapshot after issues are removed', async () => {
    const first = approvedChange('ana', 'ben');
    await evaluate(first, approvedChange('cat', 'dan'));
    await anchorProject(ctx, PROJECT);
    await forgetIssues(ctx.db, PROJECT, [first]);
    await anchorProject(ctx, PROJECT);
    const pack = await buildPack(ctx, PROJECT);
    expect(leafHashesAt(pack.leafRanges, 1)).toHaveLength(16);
    expect(leafHashesAt(pack.leafRanges, 2)).toHaveLength(8);
    expect(verifyPack(pack).ok).toBe(true);
  });

  it('recovers from an attempt that stopped halfway', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    await anchorProject(ctx, PROJECT);
    await evaluate(approvedChange('cat', 'dan'));
    const { query } = ctx.db;
    ctx.db.query = async (sql, params) => {
      if (sql.startsWith('INSERT INTO snapshots ')) throw new Error('connection lost');
      return query(sql, params) as never;
    };
    await expect(takeSnapshot(ctx, PROJECT)).rejects.toThrow('connection lost');
    ctx.db.query = query;
    await anchorProject(ctx, PROJECT);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);
  });

  it('takes over a lock that was left behind', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    const lock = (age: number) =>
      ctx.db.query('REPLACE INTO app_meta (meta_key, meta_value) VALUES (?, ?)', [`lock:${PROJECT}`, ctx.now() - age]);
    await lock(1000);
    await expect(takeSnapshot(ctx, PROJECT)).rejects.toThrow('Another snapshot');
    await lock(10 * 60_000);
    expect((await takeSnapshot(ctx, PROJECT)).seq).toBe(1);
  });

  it('pages the export without losing records', async () => {
    await evaluate(approvedChange('ana', 'ben'));
    await anchorProject(ctx, PROJECT);
    const index = await buildPackIndex(ctx, PROJECT);
    const { leaves, next } = await packLeaves(ctx, PROJECT, 0);
    expect(next).toBeNull();
    expect(verifyPack({ ...index, leaves }).ok).toBe(true);
    expect((await packLeaves(ctx, PROJECT, 5)).leaves).toHaveProperty([index.leafRanges[5]![0]]);
  });
});

describe('tamper demo', () => {
  it('stays locked until an admin enables it', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    await expect(tamperDemo(ctx, PROJECT, ctx.settings)).rejects.toThrow('Settings');
  });

  it('turns verification red and back to green', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    await tamperDemo(ctx, PROJECT, { ...ctx.settings, tamperDemoEnabled: true });
    const { checks } = await verifyProject(ctx, PROJECT);
    expect(checks.find((check) => check.id === 'leaves')?.ok).toBe(false);
    await undoTamper(ctx, PROJECT);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);
  });
});

describe('audit samples', () => {
  const request = {
    controlCode: 'CC8.1-APPROVAL',
    from: NOW - 60 * DAY,
    to: NOW + DAY,
    size: 3,
    includeFixtures: true,
    auditorSeed: null as string | null
  };

  beforeEach(async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
  });

  it('commits first and reveals from the next ledger entry', async () => {
    const committed = await commitSample(ctx, PROJECT, request);
    expect(committed).toMatchObject({ seed: null, selectedKeys: [] });
    const revealed = await revealSample(ctx, PROJECT, committed.id);
    expect(revealed.selectedKeys).toHaveLength(3);
    const anchors = await readAnchors(ctx.jira, (await getLedger(ctx.db, PROJECT))!);
    const next = anchors[anchors.findIndex((entry) => entry.historyId === committed.commitHistoryId) + 1]!;
    expect(revealed.seed).toBe(`${next.historyId}:${next.createdAt}`);
  });

  it('keeps the first seed when later anchors exist', async () => {
    const { id } = await commitSample(ctx, PROJECT, request);
    await anchorProject(ctx, PROJECT);
    await anchorProject(ctx, PROJECT);
    const revealed = await revealSample(ctx, PROJECT, id);
    expect(await revealSample(ctx, PROJECT, id)).toEqual(revealed);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);
  });

  it('draws at once with an auditor seed and commits to that seed', async () => {
    const sample = await commitSample(ctx, PROJECT, { ...request, auditorSeed: 'dice-4-6-1-3' });
    expect(sample.selectedKeys).toHaveLength(3);
    const pack = await buildPack(ctx, PROJECT);
    expect(verifyPack(pack).ok).toBe(true);
    pack.samples[0]!.seed = 'another-seed';
    expect(verifyPack(pack).ok).toBe(false);
  });

  it('exposes a population that was changed afterwards', async () => {
    const { id } = await commitSample(ctx, PROJECT, request);
    await revealSample(ctx, PROJECT, id);
    const pack = await buildPack(ctx, PROJECT);
    pack.samples[0]!.population.issueKeys.pop();
    expect(verifyPack(pack).checks.at(-1)).toMatchObject({ id: 'samples', ok: false });
  });

  it('keeps abandoned commitments visible', async () => {
    await commitSample(ctx, PROJECT, request);
    await commitSample(ctx, PROJECT, { ...request, size: 2 });
    expect(await listSamples(ctx.db, PROJECT)).toHaveLength(2);
  });

  it('explains requests it cannot use', async () => {
    await expect(commitSample(ctx, PROJECT, { ...request, size: 0 })).rejects.toThrow('sample size');
    await expect(commitSample(ctx, PROJECT, { ...request, to: request.from })).rejects.toThrow('start date');
    await expect(commitSample(ctx, PROJECT, { ...request, auditorSeed: 'short' })).rejects.toThrow('auditor seed');
    await expect(commitSample(ctx, PROJECT, { ...request, to: request.from + 1 })).rejects.toThrow('No approved');
  });
});

describe('privacy', () => {
  it('erases closed accounts, keeps proofs valid and never maps them again', async () => {
    const key = approvedChange('ana', 'ben');
    await evaluate(key);
    await anchorProject(ctx, PROJECT);
    const ana = new Pseudonymiser(ctx.salt).of('acc-ana');

    const report = await reportPersonalData(ctx, async (accounts) => {
      expect(accounts.map((account) => account.accountId).sort()).toEqual(['acc-ana', 'acc-ben']);
      return [{ accountId: 'acc-ana', status: 'closed' }];
    });
    expect(report).toEqual({ erased: 1 });
    expect(await findActors(ctx.db, [ana])).toEqual([]);
    expect((await verifyProject(ctx, PROJECT)).ok).toBe(true);

    await scanProject(ctx, PROJECT);
    expect(await findActors(ctx.db, [ana])).toEqual([]);
  });

  it('reports at most once every seven days', async () => {
    const report = async () => [];
    expect(await reportPersonalData(ctx, report)).toEqual({ erased: 0 });
    ctx.jira.clock += 6 * DAY;
    expect(await reportPersonalData(ctx, report)).toBeNull();
    ctx.jira.clock += DAY;
    expect(await reportPersonalData(ctx, report)).toEqual({ erased: 0 });
  });

  it('leaves made-up people out of the report', async () => {
    await seedDemo(ctx, PROJECT, 'acc-me');
    const accounts = (await listReportableActors(ctx.db)).map((actor) => actor.accountId);
    expect(accounts.every((id) => id.startsWith('acc-'))).toBe(true);
  });
});

describe('project settings', () => {
  it('finds an Approved status and otherwise uses the final one', () => {
    const board = [
      { name: 'To Do', category: 'new' },
      { name: 'Done', category: 'done' }
    ];
    expect(detectApprovedStatuses(board)).toEqual(['Done']);
    const approved = { name: 'Approved', category: 'indeterminate' };
    expect(detectApprovedStatuses([...board, approved, { name: 'Not approved', category: 'new' }])).toEqual(['Approved']);
  });

  it('ignores invalid values from the browser', () => {
    const bad = { windowDays: 'x', maxApproverShare: 9, approvedStatusNames: [''], approverFieldId: 'drop' };
    expect(mergeSettings(DEFAULT_SETTINGS, bad as never)).toEqual({ ...DEFAULT_SETTINGS, maxApproverShare: 1 });
  });

  it('turns Confluence links into ARIs', () => {
    const expected = 'ari:cloud:confluence:cloud-1:page/123';
    expect(toPageAri('https://x.atlassian.net/wiki/spaces/SEC/pages/123/Policy', 'cloud-1')).toBe(expected);
    expect(toPageAri(expected, 'other')).toBe(expected);
    expect(toPageAri('https://example.com', 'cloud-1')).toBeNull();
  });

  it('treats an automation approval as unverified in a real project', async () => {
    const issue = ctx.jira.create({ assignee: person('ana') });
    ctx.jira.move(issue.key, 'Approved', APP);
    await evaluate(issue.key);
    expect((await resultOf(issue.key, 'CC8.1-APPROVAL'))?.result).toBe('UNVERIFIED');
    expect(gateOf(issue.key).result).toBe('FAIL');
  });
});
