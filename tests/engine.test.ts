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
});
