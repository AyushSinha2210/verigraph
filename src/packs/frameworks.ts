import type { Control } from '../engine/types';

const SOC2 = 'SOC 2';
const ISO = 'ISO 27001:2022';

/** Framework packs are data. Add one only after checking its clause numbers against the standard. */
export const CONTROLS: readonly Control[] = [
  {
    code: 'CC8.1-APPROVAL',
    framework: SOC2,
    clause: 'CC8.1',
    title: 'Someone other than the implementer approves each change',
    checks: ['I1'],
    evidenceGates: [],
    maxPolicyAgeDays: null
  },
  {
    code: 'CC8.1-REVIEW',
    framework: SOC2,
    clause: 'CC8.1',
    title: 'Approvers do not approve code they wrote',
    checks: ['I2'],
    evidenceGates: [],
    maxPolicyAgeDays: null
  },
  {
    code: 'CC8.1-EVIDENCE',
    framework: SOC2,
    clause: 'CC8.1',
    title: 'Each change keeps a description and test evidence',
    checks: ['GATES'],
    evidenceGates: ['description', 'attachment'],
    maxPolicyAgeDays: null
  },
  {
    code: 'CC8.1-POLICY',
    framework: SOC2,
    clause: 'CC8.1',
    title: 'Changes follow a policy reviewed in the last year',
    checks: ['POLICY_AGE'],
    evidenceGates: [],
    maxPolicyAgeDays: 365
  },
  {
    code: 'A.5.3-RINGS',
    framework: ISO,
    clause: 'A.5.3',
    title: 'Approvals are not traded or concentrated',
    checks: ['I4'],
    evidenceGates: [],
    maxPolicyAgeDays: null
  },
  {
    code: 'A.5.3-TEAMS',
    framework: ISO,
    clause: 'A.5.3',
    title: 'Approvers sit outside the implementer’s team',
    checks: ['I3'],
    evidenceGates: [],
    maxPolicyAgeDays: null
  },
  {
    code: 'A.8.32-CHANGE',
    framework: ISO,
    clause: 'A.8.32',
    title: 'Changes are described and independently approved',
    checks: ['I1', 'GATES'],
    evidenceGates: ['description'],
    maxPolicyAgeDays: null
  },
  {
    code: 'A.8.32-CUSTODY',
    framework: ISO,
    clause: 'A.8.32',
    title: 'Implementers do not own the policy they follow',
    checks: ['I5'],
    evidenceGates: [],
    maxPolicyAgeDays: null
  }
];
