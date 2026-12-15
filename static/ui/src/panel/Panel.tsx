import { router } from '@forge/bridge';
import { useState } from 'preact/hooks';
import type { CheckResult, Evaluation } from '../../../../src/engine/types';
import type { IssueView } from '../../../../src/services/issueView';
import { Button, DemoTag, Loading, Notice, VerdictBadge } from '../components/ui';
import { call } from '../lib/call';
import { useAction, useLoad } from '../lib/hooks';
import { CHECK_NAMES, explain } from '../lib/labels';
import { ProofDrawer } from './ProofDrawer';

const ORDER = { FAIL: 0, DRIFT: 1, UNVERIFIED: 2, PASS: 3 };

/** Several controls share a check. People think in checks, so each one is listed once, worst first. */
export function uniqueChecks(evaluations: readonly Evaluation[]): CheckResult[] {
  const byCheck = new Map<string, CheckResult>();
  for (const check of evaluations.flatMap((evaluation) => evaluation.checks)) {
    const seen = byCheck.get(check.id);
    if (!seen || ORDER[check.verdict] < ORDER[seen.verdict]) byCheck.set(check.id, check);
  }
  return [...byCheck.values()].sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict]);
}

function Headline({ issue }: { issue: IssueView }) {
  const open = issue.gate.result === 'PASS';
  return (
    <div class="headline">
      <VerdictBadge verdict={open ? 'PASS' : 'FAIL'} />
      <strong>
        {open ? 'An independent person approved this change.' : `Not cleared for release: ${issue.gate.summary}.`}
      </strong>
      {issue.isFixture && <DemoTag />}
    </div>
  );
}
