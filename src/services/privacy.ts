import { eraseActor, listReportableActors, touchActors } from '../data/actors';
import { getMeta, setMeta } from '../data/meta';
import type { Ctx } from './context';

export type ReportAccounts = (
  accounts: { accountId: string; updatedAt: string }[]
) => Promise<{ accountId: string; status: 'closed' | 'updated' }[]>;

const LAST_REPORT = 'privacy-report-at';
const CYCLE_MS = 7 * 86_400_000;

/**
 * Tells Atlassian which accounts are stored and erases the ones that were closed.
 * Atlassian asks for one report per account every seven days and no more often.
 */
export async function reportPersonalData(ctx: Ctx, report: ReportAccounts): Promise<{ erased: number } | null> {
  const now = ctx.now();
  if (now - Number((await getMeta(ctx.db, LAST_REPORT)) ?? 0) < CYCLE_MS) return null;

  const actors = await listReportableActors(ctx.db);
  const byAccount = new Map(actors.map((actor) => [actor.accountId, actor.pseudonym]));
  const responses = await report(
    actors.map((actor) => ({ accountId: actor.accountId, updatedAt: new Date(actor.createdAt).toISOString() }))
  );
  const pick = (status: 'closed' | 'updated') =>
    responses.flatMap((entry) => (entry.status === status ? (byAccount.get(entry.accountId) ?? []) : []));

  const closed = pick('closed');
  for (const pseudonym of closed) await eraseActor(ctx.db, pseudonym, now);
  // No profile data is stored, so an updated account only needs a fresh retrieval date.
  await touchActors(ctx.db, pick('updated'), now);
  await setMeta(ctx.db, LAST_REPORT, String(now));
  return { erased: closed.length };
}
