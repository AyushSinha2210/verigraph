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

export function Panel() {
  const loaded = useLoad(() => call('issue'), []);
  const [enriched, setEnriched] = useState<IssueView | null>(null);
  const [remediation, setRemediation] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  if (loaded.error) {
    return (
      <Notice tone="error">
        {loaded.error} <Button onClick={loaded.reload}>Try again</Button>
      </Notice>
    );
  }
  if (!loaded.data) return <Loading label="Checking the approval history" />;
  if ('notSetUp' in loaded.data) {
    return <Notice>VeriGraph is not set up here. A project admin can start it from the project’s VeriGraph page.</Notice>;
  }
  if ('isLedger' in loaded.data) {
    return <Notice>This is the Audit Ledger. Keep it: auditors compare snapshots against its history.</Notice>;
  }

  const issue = enriched ?? loaded.data;
  const checks = uniqueChecks(issue.evaluations);
  const failures = checks.filter((check) => check.verdict === 'FAIL');
  const needsGraph = checks.some((check) => check.reason?.startsWith('graph_'));

  const readGraph = async () => setEnriched((await call('enrichIssue')).issue);
  const refresh = () => {
    setEnriched(null);
    loaded.reload();
  };
  const remediate = async () => {
    const findings = failures.map((check) => explain(check, issue.names));
    setRemediation((await call('remediate', { findings })).issueKey);
  };

  return (
    <main class="panel">
      <Headline issue={issue} />
      <ul class="checks">
        {checks.map((check) => (
          <li>
            <VerdictBadge verdict={check.verdict} />
            <div>
              <strong>{CHECK_NAMES[check.id]}</strong>
              <p class="hint">{explain(check, issue.names)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div class="actions">
        {failures.length > 0 && !issue.isFixture && !remediation && (
          <Button primary busy={busy === 'remediate'} onClick={() => run('remediate', remediate)}>
            Create remediation
          </Button>
        )}
        {needsGraph && (
          <Button busy={busy === 'graph'} onClick={() => run('graph', readGraph)}>
            Check with Teamwork Graph
          </Button>
        )}
        <Button busy={loaded.loading} onClick={refresh}>
          Check again
        </Button>
      </div>
      {remediation && (
        <Notice tone="good">
          Created{' '}
          <button type="button" class="link" onClick={() => void router.open(`/browse/${remediation}`)}>
            {remediation}
          </button>{' '}
          and linked it to this issue.
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <ProofDrawer />
    </main>
  );
}
