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
});
