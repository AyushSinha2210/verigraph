import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATIONS, SCHEMA_VERSION } from '../src/data/migrations';
import { saveScope } from '../src/data/controls';
import { evaluateKeys } from '../src/services/scan';
import { seedDemo } from '../src/services/seed';
import { PROJECT, type TestContext, createTestContext, person } from './support';

const state = vi.hoisted(() => ({ ctx: null as unknown, ready: true, pushed: [] as { body: unknown }[] }));

vi.mock('../src/handlers/runtime', () => ({
  createContext: async () => state.ctx,
  isReady: async () => state.ready
}));
vi.mock('../src/data/forgeDb', () => ({
  forgeDb: { query: (...args: [string, never[]]) => (state.ctx as TestContext).db.query(...args) }
}));
vi.mock('../src/jira/forgeJira', () => ({ jiraAsUser: {} }));
vi.mock('../src/graph/forgeGraph', () => ({ graphAsUser: {} }));
vi.mock('@forge/api', () => ({ privacy: { reportPersonalData: async () => [] } }));
vi.mock('@forge/sql', () => ({ migrationRunner: {} }));
vi.mock('@forge/events', () => ({
  Queue: class {
    async push(events: { body: unknown }[]) {
      state.pushed.push(...events);
    }
  }
}));

const { gateCheck, getAuditReadiness, listFailingControls, drawAuditSample, evaluateIssueCompliance } = await import(
  '../src/handlers/actions'
);
const { onDaily, onIssueEvent } = await import('../src/handlers/triggers');
const { resolverHandler } = await import('../src/handlers/resolver');

let ctx: TestContext;
let allow: { browse: boolean; admin: boolean };
