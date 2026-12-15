import { ENGINE_VERSION, type Evaluation, type Reason } from './types';

export const GATE_PROPERTY = 'verigraph.gate';

/** Stored on the issue so the workflow validator can decide without calling the app. */
export interface GateValue {
  v: 1;
  result: 'PASS' | 'FAIL';
  summary: string;
  controls: string[];
  issueUpdated: number;
  evaluatedAt: number;
  engine: string;
}
