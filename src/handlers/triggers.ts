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
