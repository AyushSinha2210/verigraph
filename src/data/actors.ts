import type { Pseudonymiser } from '../core/pseudonym';
import { type Db, queryIn, replaceRows } from './db';

export const DEMO_ACCOUNT_PREFIX = 'demo:';

export interface ActorRow {
  pseudonym: string;
  accountId: string;
  isDemo: boolean;
}
