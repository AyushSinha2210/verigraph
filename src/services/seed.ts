import { Pseudonymiser } from '../core/pseudonym';
import { restoreDemoActors } from '../data/actors';
import { forgetIssues } from '../data/evaluations';
import { type SeededKind, clearFixtures, listSeeded, saveFixtures } from '../data/fixtures';
import { getSettings } from '../data/settings';
import { JiraError } from '../jira/client';
import { defaultIssueType, toAdf } from '../jira/project';
import { DEMO_PEOPLE, LIVE_TICKET_SUMMARY, buildFixtures } from '../packs/demo';
import { type Ctx, UserError } from './context';
import { evaluateKeys } from './scan';
import { anchorProject } from './snapshot';

export const FIXTURE_PROPERTY = 'verigraph.fixture';

/**
 * Creates the demo tickets plus one real ticket for the person who pressed the button.
 * Demo people live only in VeriGraph's tables: Jira would record every app change as the app's own.
 */
export async function seedDemo(ctx: Ctx, projectKey: string, accountId: string): Promise<{ liveIssueKey: string }> {
  const settings = await getSettings(ctx.db, projectKey);
  if (!settings) throw new UserError('Set up VeriGraph in this project first.');
  const existing = (await listSeeded(ctx.db, projectKey)).find((entry) => entry.kind === 'live');
  if (existing) return { liveIssueKey: existing.issueKey };

  const approvedStatus = settings.approvedStatusNames[0]!;
  const fixtures = buildFixtures(approvedStatus, ctx.now());
  const base = {
    project: { key: projectKey },
    issuetype: { id: await defaultIssueType(ctx.jira, projectKey) }
  };
  const { issues } = await ctx.jira.request<{ issues: { id: string; key: string }[] }>(
    'POST',
    '/rest/api/3/issue/bulk',
    {
      issueUpdates: [
        ...fixtures.map((fixture) => ({
          fields: {
            ...base,
            summary: `[Demo data] ${fixture.summary}`,
            description: toAdf('Demo data from VeriGraph. The people and approvals shown for this ticket are made up.')
          },
          properties: [{ key: FIXTURE_PROPERTY, value: { demo: true } }]
        })),
        {
          fields: {
            ...base,
            summary: LIVE_TICKET_SUMMARY,
            assignee: { accountId },
            description: toAdf(
              `This ticket is real and assigned to you. Move it to "${approvedStatus}" yourself, then open the VeriGraph panel on the right.`,
              'VeriGraph reads the approval from this ticket’s history and reports that you approved your own work.'
            )
          }
        }
      ]
    }
  );
  const live = issues.at(-1);
  if (!live || issues.length !== fixtures.length + 1) throw new Error('Jira did not create every demo ticket');

  await saveFixtures(
    ctx.db,
    projectKey,
    issues.map((issue, i) => {
      const fixture = fixtures[i] ?? null;
      const kind: SeededKind = fixture ? 'fixture' : 'live';
      return { issueKey: issue.key, kind, fixture };
    })
  );
  const people = new Pseudonymiser(ctx.salt);
  await restoreDemoActors(
    ctx.db,
    Object.keys(DEMO_PEOPLE).map((id) => people.of(id))
  );
  await evaluateKeys(
    ctx,
    projectKey,
    settings,
    issues.map((issue) => issue.key)
  );
  await anchorProject(ctx, projectKey);
  return { liveIssueKey: live.key };
}

/** Deletes only issues listed in the registry. The visible property is not trusted: anyone can set it. */
export async function removeDemo(ctx: Ctx, projectKey: string): Promise<number> {
  const seeded = await listSeeded(ctx.db, projectKey);
  for (const { issueKey } of seeded) {
    try {
      await ctx.jira.request('DELETE', `/rest/api/3/issue/${encodeURIComponent(issueKey)}`);
    } catch (error) {
      if (!(error instanceof JiraError && error.status === 404)) throw error;
    }
  }
  await forgetIssues(
    ctx.db,
    projectKey,
    seeded.map((entry) => entry.issueKey)
  );
  await clearFixtures(ctx.db, projectKey);
  return seeded.length;
}
