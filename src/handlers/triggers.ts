import { privacy } from '@forge/api';
import { forgetIssues } from '../data/evaluations';
import { forgeDb } from '../data/forgeDb';
import { getSettings, listProjects } from '../data/settings';
import { projectOf } from '../jira/client';
import { getLedger } from '../jira/ledger';
import { reportPersonalData } from '../services/privacy';
import { evaluateKeys } from '../services/scan';
import { enqueue } from './queue';
import { createContext, isReady } from './runtime';

export interface TriggerContext {
  installContext?: string;
}

export async function onLifecycle(): Promise<void> {
  await enqueue([{ type: 'migrate' }]);
}

interface IssueEvent {
  eventType: string;
  selfGenerated?: boolean;
  issue: { id: string; key: string };
}

/** Runs for every issue on the site, so projects without VeriGraph leave after one small query. */
export async function onIssueEvent(event: IssueEvent, context: TriggerContext): Promise<void> {
  // The manifest filter already drops these. Checking again keeps a manifest mistake from causing a loop.
  if (event.selfGenerated) return;
  if (!(await isReady())) return;
  const projectKey = projectOf(event.issue.key);
  const settings = await getSettings(forgeDb, projectKey);
  if (!settings) return;
  if ((await getLedger(forgeDb, projectKey))?.issueId === event.issue.id) return;

  if (event.eventType === 'avi:jira:deleted:issue') {
    await forgetIssues(forgeDb, projectKey, [event.issue.key]);
    return;
  }
  await evaluateKeys(await createContext(context.installContext), projectKey, settings, [event.issue.key]);
}
