import { DatabaseSync } from 'node:sqlite';
import { seedControls } from '../src/data/controls';
import type { Db, SqlValue } from '../src/data/db';
import { MIGRATIONS } from '../src/data/migrations';
import { DEFAULT_SETTINGS, type ProjectSettings, saveSettings } from '../src/data/settings';
import type { RawHistory, RawUser } from '../src/engine/raw';
import type { Control, Evidence, GraphFacts, Policy } from '../src/engine/types';
import { type Jira, JiraError, type Method } from '../src/jira/client';
import type { Ctx } from '../src/services/context';

export const NOW = Date.UTC(2026, 11, 15, 12);
export const DAY = 86_400_000;
export const PROJECT = 'PAY';

/** Runs the production SQL unchanged. The app only uses statements MySQL and SQLite both accept. */
export function createEmptyDb(): Db {
  const database = new DatabaseSync(':memory:');
  return {
    async query<Row>(sql: string, params: SqlValue[] = []): Promise<Row[]> {
      const statement = database.prepare(sql);
      if (/^\s*SELECT/i.test(sql)) return statement.all(...params).map((row) => ({ ...row })) as Row[];
      statement.run(...params);
      return [];
    }
  };
}

export async function createDb(): Promise<Db> {
  const db = createEmptyDb();
  for (const [, ddl] of MIGRATIONS) await db.query(ddl);
  return db;
}

export const person = (name: string): RawUser => ({ accountId: `acc-${name}`, accountType: 'atlassian' });
export const APP: RawUser = { accountId: 'acc-app', accountType: 'app' };

const PROJECT_STATUSES = [
  {
    subtask: false,
    statuses: [
      { name: 'To Do', statusCategory: { key: 'new' } },
      { name: 'In Review', statusCategory: { key: 'indeterminate' } },
      { name: 'Approved', statusCategory: { key: 'indeterminate' } },
      { name: 'Done', statusCategory: { key: 'done' } }
    ]
  }
];

interface FakeIssue {
  id: string;
  key: string;
  fields: Record<string, unknown>;
  properties: Record<string, unknown>;
  histories: RawHistory[];
}

/** An in-memory Jira with just the endpoints VeriGraph calls. Writes made through it count as the app's. */
export class FakeJira implements Jira {
  readonly issues = new Map<string, FakeIssue>();
  readonly calls: string[] = [];
  ledgerFieldWorks = true;
  clock = NOW;
  #nextId = 1000;
  #nextHistory = 50_000;

  find(idOrKey: string): FakeIssue {
    const issue = [...this.issues.values()].find((entry) => entry.id === idOrKey || entry.key === idOrKey);
    if (!issue) throw new JiraError(404, 'GET', '/issue', 'Issue does not exist');
    return issue;
  }

  create(fields: Record<string, unknown> = {}, project = PROJECT): FakeIssue {
    const id = String(this.#nextId++);
    const key = `${project}-${this.issues.size + 1}`;
    const issue: FakeIssue = {
      id,
      key,
      fields: {
        project: { id: '10', key: project },
        issuetype: { name: 'Task' },
        status: { name: 'To Do', statusCategory: { key: 'new' } },
        assignee: null,
        attachment: [],
        issuelinks: [],
        fixVersions: [],
        updated: new Date(this.clock).toISOString(),
        ...fields
      },
      properties: {},
      histories: []
    };
    this.issues.set(key, issue);
    return issue;
  }

  record(key: string, author: RawUser | null, items: RawHistory['items'], at = this.clock): RawHistory {
    const issue = this.find(key);
    const history = { id: String(this.#nextHistory++), created: new Date(at).toISOString(), author, items };
    issue.histories.push(history);
    issue.fields.updated = new Date(at).toISOString();
    return history;
  }

  move(key: string, to: string, author: RawUser, at = this.clock): void {
    const issue = this.find(key);
    const from = (issue.fields.status as { name: string }).name;
    const category = to === 'Done' ? 'done' : to === 'To Do' ? 'new' : 'indeterminate';
    issue.fields.status = { name: to, statusCategory: { key: category } };
    this.record(key, author, [{ field: 'status', fromString: from, toString: to }], at);
  }

  assign(key: string, to: RawUser | null, author: RawUser, at = this.clock): void {
    const issue = this.find(key);
    const from = (issue.fields.assignee as RawUser | null)?.accountId ?? null;
    issue.fields.assignee = to;
    this.record(key, author, [{ field: 'assignee', from, to: to?.accountId ?? null }], at);
  }

  async request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    this.calls.push(`${method} ${path.split('?')[0]}`);
    return structuredClone(this.#route(method, path, body)) as T;
  }

  #route(method: Method, path: string, body: any): unknown {
    const [route = '', query = ''] = path.split('?');
    const parts = route.replace('/rest/api/3/', '').split('/');
    switch (`${method} ${parts[0]}`) {
      case 'POST search':
        return { issues: [...this.issues.values()] };
      case 'POST changelog':
        return {
          issueChangeLogs: body.issueIdsOrKeys.map((id: string) => ({
            issueId: id,
            changeHistories: this.find(id).histories
          }))
        };
      case 'POST permissions':
        return {
          projectPermissions: body.projectPermissions.map(({ permissions, ...target }: any) => ({
            permission: permissions[0],
            ...target
          }))
        };
      case 'GET project':
        return parts[2] === 'statuses' ? PROJECT_STATUSES : { id: '10', key: parts[1] };
      case 'GET field':
        return this.ledgerFieldWorks
          ? [{ id: 'customfield_1', schema: { custom: 'ari:cloud:ecosystem::extension/a/b/static/ledger-anchor' } }]
          : [];
      case 'GET user':
        return {
          values: new URLSearchParams(query)
            .getAll('accountId')
            .map((id) => ({ accountId: id, accountType: id === 'acc-app' ? 'app' : 'atlassian', displayName: id.slice(4) }))
        };
      case 'PUT app':
        return this.#writeAnchor(String(body.updates[0].issueIds[0]), { field: 'VeriGraph', toString: body.updates[0].value });
      default:
        return this.#issueRoute(method, parts, body);
    }
  }

  #writeAnchor(id: string, item: RawHistory['items'][number]): void {
    this.clock += 1;
    this.record(this.find(id).key, APP, [item]);
  }

  #issueRoute(method: Method, parts: string[], body: any): unknown {
    const [, target = '', action] = parts;
    if (method === 'POST' && target === 'bulkfetch') {
      return { issues: [...this.issues.values()].filter((issue) => body.issueIdsOrKeys.includes(issue.key)) };
    }
    if (method === 'POST' && target === 'bulk') {
      return { issues: body.issueUpdates.map((update: any) => this.create({ ...update.fields })) };
    }
    if (method === 'POST') return this.create(body.fields);
    if (target === 'createmeta') return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
    if (action === 'changelog') return { values: this.find(target).histories, isLast: true };
    if (action === 'properties') {
      this.find(target).properties[parts[3]!] = body;
      return undefined;
    }
    if (method === 'DELETE') return void this.issues.delete(this.find(target).key);
    if (method === 'PUT') {
      return this.#writeAnchor(target, { field: 'summary', fromString: '', toString: body.fields.summary });
    }
    return this.find(target);
  }
}

export interface TestContext extends Ctx {
  jira: FakeJira;
  settings: ProjectSettings;
}

export async function createTestContext(overrides: Partial<ProjectSettings> = {}): Promise<TestContext> {
  const db = await createDb();
  const jira = new FakeJira();
  const settings = { ...DEFAULT_SETTINGS, ...overrides };
  await seedControls(db);
  await saveSettings(db, PROJECT, settings, NOW);
  return { db, jira, settings, salt: 'test-salt-'.repeat(4), now: () => jira.clock };
}

export function makeControl(overrides: Partial<Control> = {}): Control {
  return {
    code: 'TEST',
    framework: 'Test',
    clause: '1',
    title: 'Test control',
    checks: ['I1'],
    evidenceGates: [],
    maxPolicyAgeDays: null,
    ...overrides
  };
}

export function makeEvidence(overrides: Partial<Evidence> = {}): Evidence {
  return {
    issueId: '1',
    issueKey: 'PAY-1',
    issueType: 'Task',
    updatedAt: NOW,
    isDone: false,
    implementerPs: 'p_ana',
    implementerAtApprovalPs: 'p_ana',
    priorAssigneePs: [],
    approval: { approverPs: 'p_ben', at: NOW, source: 'changelog' },
    approvalProblem: null,
    gates: { description: true, attachment: true, linked_issue: false, fix_version: false },
    isFixture: false,
    ...overrides
  };
}

const ok = <T>(value: T) => ({ status: 'ok' as const, value, fetchedAt: NOW });

export function makeFacts(overrides: Partial<GraphFacts> = {}): GraphFacts {
  return {
    pullRequests: ok([{ id: 'pr-1', authorPs: 'p_ana' }]),
    implementerTeams: ok(['team-a']),
    approverTeams: ok(['team-b']),
    ...overrides
  };
}

export function makePolicy(overrides: Partial<Policy> = {}): Policy {
  return {
    pageAri: 'page-1',
    reviewedAt: NOW - 30 * DAY,
    custody: ok({ owners: ['p_cat'], contributors: [] }),
    ...overrides
  };
}
