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
