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
});
