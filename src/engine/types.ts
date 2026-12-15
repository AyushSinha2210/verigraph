export const ENGINE_VERSION = '1.0.0';

/** Pseudonym of an account. The engine never sees raw account IDs. */
export type Ps = string;

export type Verdict = 'PASS' | 'FAIL' | 'DRIFT' | 'UNVERIFIED';

export type CheckId = 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'GATES' | 'POLICY_AGE';
