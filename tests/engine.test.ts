import { describe, expect, it } from 'vitest';
import { analyzeApprovals, edgeId } from '../src/engine/approvalGraph';
import { CHECKS, type CheckInput } from '../src/engine/checks';
import { evaluateControl, reasonsOf, worstVerdict } from '../src/engine/evaluate';
import { extractEvidence } from '../src/engine/extract';
import { computeGate } from '../src/engine/gate';
import type { RawHistory, RawIssue, RawUser } from '../src/engine/raw';
import type { CheckId, Fact, Verdict } from '../src/engine/types';
import { CONTROLS } from '../src/packs/frameworks';
import { APP, DAY, NOW, makeControl, makeEvidence, makeFacts, makePolicy, person } from './support';

const options = {
  approvedStatusNames: ['Approved'],
  approverFieldId: null as string | null,
  isFixture: false,
  pseudonym: (id: string) => `p_${id}`
};

function issue(fields: RawIssue['fields'] = {}): RawIssue {
  return {
    id: '1',
    key: 'PAY-1',
    fields: { assignee: person('ana'), status: { name: 'Approved', statusCategory: { key: 'indeterminate' } }, ...fields }
  };
}

let nextId = 1;
const change = (author: RawUser | null, at: number, item: RawHistory['items'][number]): RawHistory => ({
  id: String(nextId++),
  created: at,
  author,
  items: [item]
});
const moved = (author: RawUser | null, at: number, from: string, to: string) =>
  change(author, at, { field: 'status', fromString: from, toString: to });
const assigned = (at: number, from: string | null, to: string | null) =>
  change(person('lead'), at, { field: 'assignee', from, to });

describe('evidence extraction', () => {
  it('takes the approver from the changelog', () => {
    const evidence = extractEvidence(issue(), [moved(person('ben'), 5, 'Review', 'Approved')], options);
    expect(evidence.approval).toEqual({ approverPs: 'p_acc-ben', at: 5, source: 'changelog' });
  });

  it('matches status names without regard to case or spaces', () => {
    const evidence = extractEvidence(issue(), [moved(person('ben'), 5, 'Review', ' APPROVED ')], options);
    expect(evidence.approval).not.toBeNull();
  });

  it('never counts an app as an approver', () => {
    const evidence = extractEvidence(issue(), [moved(APP, 5, 'Review', 'Approved')], options);
    expect(evidence).toMatchObject({ approval: null, approvalProblem: 'non_human_actor' });
  });

  it('lets a later app approval replace an earlier human one', () => {
    const histories = [
      moved(person('ben'), 5, 'Review', 'Approved'),
      moved(person('ben'), 6, 'Approved', 'Review'),
      moved(APP, 7, 'Review', 'Approved')
    ];
    expect(extractEvidence(issue(), histories, options).approvalProblem).toBe('non_human_actor');
  });

  it('refuses an author whose account type is unknown', () => {
    const evidence = extractEvidence(issue(), [moved({ accountId: 'x' }, 5, 'Review', 'Approved')], options);
    expect(evidence.approvalProblem).toBe('unknown_actor_type');
  });

  it('cancels an approval when the issue goes back to an earlier status', () => {
    const histories = [
      moved(person('ana'), 1, 'To Do', 'Review'),
      moved(person('ben'), 2, 'Review', 'Approved'),
      moved(person('ana'), 3, 'Approved', 'Review')
    ];
    const back = issue({ status: { name: 'Review', statusCategory: { key: 'indeterminate' } } });
    expect(extractEvidence(back, histories, options).approvalProblem).toBe('approval_withdrawn');
  });

  it('keeps an approval when the issue moves forward to a new status', () => {
    const histories = [moved(person('ben'), 2, 'Review', 'Approved'), moved(person('ana'), 3, 'Approved', 'Deploying')];
    const ahead = issue({ status: { name: 'Deploying', statusCategory: { key: 'indeterminate' } } });
    expect(extractEvidence(ahead, histories, options).approval?.approverPs).toBe('p_acc-ben');
  });

  it('rebuilds who was assigned at the moment of approval', () => {
    const histories = [
      assigned(1, null, 'acc-dan'),
      assigned(2, 'acc-dan', 'acc-eve'),
      moved(person('ben'), 3, 'Review', 'Approved'),
      assigned(4, 'acc-eve', 'acc-ana')
    ];
    const evidence = extractEvidence(issue(), histories, options);
    expect(evidence.implementerAtApprovalPs).toBe('p_acc-eve');
    expect(evidence.implementerPs).toBe('p_acc-ana');
    expect(evidence.priorAssigneePs.sort()).toEqual(['p_acc-dan', 'p_acc-eve']);
  });

  it('sees through a reassignment made in the approving transition itself', () => {
    const history: RawHistory = {
      id: '9',
      created: 5,
      author: person('ana'),
      items: [
        { field: 'status', fromString: 'Review', toString: 'Approved' },
        { field: 'assignee', from: 'acc-ana', to: 'acc-dan' }
      ]
    };
    const evidence = extractEvidence(issue({ assignee: person('dan') }), [history], options);
    expect(evidence.implementerAtApprovalPs).toBe('p_acc-ana');
  });

  it('falls back to the approver field when the changelog has no approval', () => {
    const picked = issue({ customfield_5: [person('ben')] });
    const evidence = extractEvidence(picked, [], { ...options, approverFieldId: 'customfield_5' });
    expect(evidence.approval).toEqual({ approverPs: 'p_acc-ben', at: null, source: 'field' });
  });

  it('treats an empty rich text document as no description', () => {
    const empty = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '  ' }] }] };
    expect(extractEvidence(issue({ description: empty }), [], options).gates.description).toBe(false);
  });

  it('copes with changelog items that have no target label', () => {
    const histories = [change(person('ben'), 1, { field: 'status', fromString: 'Review' })];
    expect(extractEvidence(issue(), histories, options).approval).toBeNull();
  });
});

function run(id: CheckId, overrides: Partial<CheckInput> = {}) {
  return CHECKS[id]({
    control: makeControl({ evidenceGates: ['description', 'attachment'], maxPolicyAgeDays: 365 }),
    evidence: makeEvidence(),
    facts: makeFacts(),
    policy: makePolicy(),
    graph: analyzeApprovals([], { maxApproverShare: 0.6, minChangesForShare: 4 }),
    now: NOW,
    ...overrides
  });
}

const missing = <T>(status: Fact<T>['status']): Fact<T> => ({ status, value: null, fetchedAt: null });

describe('I1 distinct human actor', () => {
  it('passes for an independent human', () => {
    expect(run('I1').verdict).toBe('PASS');
  });

  it('fails a self-approval', () => {
    const evidence = makeEvidence({ approval: { approverPs: 'p_ana', at: NOW, source: 'changelog' } });
    expect(run('I1', { evidence })).toMatchObject({ verdict: 'FAIL', reason: 'approver_is_implementer' });
  });

  it('fails when the work is reassigned to hide a self-approval', () => {
    const evidence = makeEvidence({ implementerPs: 'p_dan', implementerAtApprovalPs: 'p_ben' });
    expect(run('I1', { evidence }).verdict).toBe('FAIL');
  });

  it('fails when the approver wrote a linked pull request', () => {
    const facts = makeFacts({ pullRequests: { status: 'ok', value: [{ id: 'x', authorPs: 'p_ben' }], fetchedAt: 1 } });
    expect(run('I1', { facts }).reason).toBe('approver_is_pr_author');
  });

  it('does not vouch for an approver who held the ticket earlier', () => {
    const evidence = makeEvidence({ priorAssigneePs: ['p_ben'] });
    expect(run('I1', { evidence })).toMatchObject({ verdict: 'UNVERIFIED', reason: 'approver_was_assignee' });
  });

  it('reports drift when the assignee changed after approval', () => {
    const evidence = makeEvidence({ implementerPs: 'p_dan' });
    expect(run('I1', { evidence })).toMatchObject({ verdict: 'DRIFT', reason: 'implementer_changed' });
  });

  it('never passes an app approval', () => {
    const evidence = makeEvidence({ approval: null, approvalProblem: 'non_human_actor' });
    expect(run('I1', { evidence })).toMatchObject({ verdict: 'UNVERIFIED', reason: 'non_human_actor' });
  });

  it('fails finished work without an approval but waits for open work', () => {
    expect(run('I1', { evidence: makeEvidence({ approval: null, isDone: true }) }).reason).toBe('done_without_approval');
    expect(run('I1', { evidence: makeEvidence({ approval: null }) }).reason).toBe('approval_pending');
  });

  it('reports a missing approval as one failure, not one for every check', () => {
    const evidence = makeEvidence({ approval: null, isDone: true });
    expect(run('I1', { evidence }).verdict).toBe('FAIL');
    for (const id of ['I2', 'I3', 'I4'] as const) {
      expect(run(id, { evidence })).toMatchObject({ verdict: 'UNVERIFIED', reason: 'done_without_approval' });
    }
  });

  it('cannot judge work that nobody is assigned to', () => {
    const evidence = makeEvidence({ implementerPs: null, implementerAtApprovalPs: null });
    expect(run('I1', { evidence }).reason).toBe('no_implementer');
  });
});

describe('graph checks', () => {
  const unusable: Fact<never>['status'][] = [
    'empty',
    'not_fetched',
    'expired',
    'scope_missing',
    'consent_missing',
    'rate_limited',
    'error'
  ];

  it.each(unusable)('never pass when the fact is %s', (status) => {
    const facts = { pullRequests: missing<never>(status), implementerTeams: missing<never>(status), approverTeams: missing<never>(status) };
    const policy = makePolicy({ custody: missing(status) });
    for (const id of ['I2', 'I3', 'I5'] as const) {
      const result = run(id, { facts, policy });
      expect(result.verdict).toBe('UNVERIFIED');
      expect(result.reason).toBeTruthy();
    }
  });

  it('I2 fails when the approver wrote one of several pull requests', () => {
    const value = [
      { id: 'a', authorPs: 'p_ana' },
      { id: 'b', authorPs: 'p_ben' }
    ];
    expect(run('I2', { facts: makeFacts({ pullRequests: { status: 'ok', value, fetchedAt: 1 } }) })).toMatchObject({
      verdict: 'FAIL',
      detail: { pullRequests: ['b'] }
    });
  });

  it('I2 does not pass when an author is unknown', () => {
    const value = [{ id: 'a', authorPs: null }];
    const facts = makeFacts({ pullRequests: { status: 'ok', value, fetchedAt: 1 } });
    expect(run('I2', { facts }).reason).toBe('pr_author_unresolved');
  });

  it('I3 fails on any shared team', () => {
    const facts = makeFacts({ approverTeams: { status: 'ok', value: ['x', 'team-a'], fetchedAt: 1 } });
    expect(run('I3', { facts })).toMatchObject({ verdict: 'FAIL', detail: { teams: ['team-a'] } });
    expect(run('I3').verdict).toBe('PASS');
  });

  it('I5 fails when the implementer owns the policy', () => {
    const custody = { status: 'ok' as const, value: { owners: ['p_ana'], contributors: [] }, fetchedAt: 1 };
    expect(run('I5', { policy: makePolicy({ custody }) }).reason).toBe('implementer_owns_policy');
  });

  it('I5 notes when the implementer edited the policy', () => {
    const custody = { status: 'ok' as const, value: { owners: ['p_cat'], contributors: ['p_ana'] }, fetchedAt: 1 };
    expect(run('I5', { policy: makePolicy({ custody }) })).toMatchObject({ verdict: 'PASS', detail: { editedBy: 'p_ana' } });
  });

  it('I5 needs a mapped policy', () => {
    expect(run('I5', { policy: makePolicy({ pageAri: null }) }).reason).toBe('no_policy_mapped');
  });
});

describe('evidence and policy age', () => {
  it('names the evidence that is missing', () => {
    const gates = { description: true, attachment: false, linked_issue: false, fix_version: false };
    expect(run('GATES', { evidence: makeEvidence({ gates }) })).toMatchObject({
      verdict: 'FAIL',
      detail: { missing: ['attachment'] }
    });
  });

  it('drifts once the policy review is too old', () => {
    expect(run('POLICY_AGE', { policy: makePolicy({ reviewedAt: NOW - 366 * DAY }) }).verdict).toBe('DRIFT');
    expect(run('POLICY_AGE', { policy: makePolicy({ reviewedAt: NOW - 364 * DAY }) }).verdict).toBe('PASS');
    expect(run('POLICY_AGE', { policy: makePolicy({ reviewedAt: null }) }).verdict).toBe('UNVERIFIED');
  });
});

describe('I4 approval graph', () => {
  const graphOptions = { maxApproverShare: 0.6, minChangesForShare: 4 };
  const edge = (pair: string, count = 1) => {
    const [implementerPs, approverPs] = pair.split('>') as [string, string];
    return { implementerPs, approverPs, count };
  };
  const analyze = (...edges: ReturnType<typeof edge>[]) => analyzeApprovals(edges, graphOptions);

  it('finds a reciprocal pair once and flags both directions', () => {
    const { findings, flagged } = analyze(edge('a>b'), edge('b>a'));
    expect(findings).toEqual([{ reason: 'reciprocal_approvals', actors: ['a', 'b'] }]);
    expect([...flagged.keys()].sort()).toEqual(['a>b', 'b>a']);
  });

  it('finds a three-person ring once, wherever it starts', () => {
    const { findings } = analyze(edge('c>a'), edge('b>c'), edge('a>b'));
    expect(findings).toEqual([{ reason: 'approval_cycle', actors: ['a', 'b', 'c'] }]);
  });

  it('tells the two directions of a ring apart', () => {
    const { findings } = analyze(edge('a>c'), edge('c>b'), edge('b>a'));
    expect(findings).toEqual([{ reason: 'approval_cycle', actors: ['a', 'c', 'b'] }]);
  });

  it('flags concentration only above the share and the minimum', () => {
    expect(analyze(edge('a>b', 3), edge('a>c')).findings[0]).toMatchObject({ share: 0.75 });
    expect(analyze(edge('a>b', 3)).findings).toEqual([]);
    expect(analyze(edge('a>b', 3), edge('a>c', 2)).findings).toEqual([]);
  });

  it('leaves chains and self-approvals alone', () => {
    expect(analyze(edge('a>b'), edge('b>c'), edge('d>d', 9)).findings).toEqual([]);
  });

  it('fails only the changes inside the pattern', () => {
    const graph = analyze(edge('p_ana>p_ben'), edge('p_ben>p_ana'));
    expect(graph.flagged.has(edgeId('p_ana', 'p_ben'))).toBe(true);
    expect(run('I4', { graph })).toMatchObject({ verdict: 'FAIL', reason: 'reciprocal_approvals' });
    expect(run('I4').verdict).toBe('PASS');
  });

  it('stays fast with thousands of approval pairs', () => {
    const edges = Array.from({ length: 8000 }, (_, i) => edge(`u${i % 400}>v${(i * 7) % 399}`));
    const started = performance.now();
    analyzeApprovals(edges, graphOptions);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('evaluation', () => {
  it('lets the worst check decide', () => {
    const order: Verdict[] = ['PASS', 'UNVERIFIED', 'DRIFT', 'FAIL'];
    order.forEach((verdict, i) => expect(worstVerdict(order.slice(0, i + 1))).toBe(verdict));
    expect(worstVerdict([])).toBe('UNVERIFIED');
  });

  it('collects each reason once', () => {
    const evidence = makeEvidence({ approval: null });
    const evaluation = evaluateControl({
      control: makeControl({ checks: ['I1', 'I4'] }),
      evidence,
      facts: makeFacts(),
      policy: makePolicy(),
      graph: analyzeApprovals([], { maxApproverShare: 1, minChangesForShare: 1 }),
      now: NOW
    });
    expect(reasonsOf(evaluation)).toEqual(['approval_pending']);
  });

  it('ships eight controls with unique codes and allowed clauses', () => {
    expect(new Set(CONTROLS.map((control) => control.code)).size).toBe(8);
    expect(new Set(CONTROLS.map((control) => control.clause))).toEqual(new Set(['CC8.1', 'A.5.3', 'A.8.32']));
  });
});

describe('release gate', () => {
  const evaluation = (id: CheckId, verdict: Verdict, reason: 'same_team' | 'approval_pending' | null = null) => ({
    controlCode: `C-${id}`,
    result: verdict,
    checks: [{ id, verdict, reason }]
  });

  it('opens for a proven approval even when graph data is missing', () => {
    expect(computeGate([evaluation('I1', 'PASS'), evaluation('I3', 'UNVERIFIED')], 1, 2).result).toBe('PASS');
  });

  it('stays shut while the approval is unproven', () => {
    const gate = computeGate([evaluation('I1', 'UNVERIFIED', 'approval_pending')], 1, 2);
    expect(gate).toMatchObject({ result: 'FAIL', summary: 'no human approval is recorded yet' });
  });

  it('stays shut when any control fails and says why', () => {
    const gate = computeGate([evaluation('I1', 'PASS'), evaluation('I3', 'FAIL', 'same_team')], 1, 2);
    expect(gate).toMatchObject({ result: 'FAIL', controls: ['C-I3'], summary: 'the approver is on the same team' });
  });

  it('stays shut when independence was never checked', () => {
    expect(computeGate([], 1, 2).result).toBe('FAIL');
  });
});
