import { eraseActor, listReportableActors, touchActors } from '../data/actors';
import { getMeta, setMeta } from '../data/meta';
import type { Ctx } from './context';

export type ReportAccounts = (
  accounts: { accountId: string; updatedAt: string }[]
) => Promise<{ accountId: string; status: 'closed' | 'updated' }[]>;

const LAST_REPORT = 'privacy-report-at';
const CYCLE_MS = 7 * 86_400_000;
