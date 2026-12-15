import { DEMO_ACCOUNT_PREFIX } from '../data/actors';
import type { RawHistory, RawIssue, RawUser } from '../engine/raw';
import type { Fact, PolicyCustody, PullRequest } from '../engine/types';

/** Made-up people. They exist only in VeriGraph's own tables and never in Jira. */
export const DEMO_PEOPLE: Record<string, string> = {
  'demo:maya': 'Maya Okafor',
  'demo:jonas': 'Jonas Lindqvist',
  'demo:priya': 'Priya Raman',
  'demo:liam': 'Liam Doyle',
  'demo:sofia': 'Sofia Marques',
  'demo:chen': 'Chen Wei',
  'demo:omar': 'Omar Haddad'
};

type Person = 'maya' | 'jonas' | 'priya' | 'liam' | 'sofia' | 'chen' | 'omar';

const TEAMS: Record<Person, string[]> = {
  maya: ['payments'],
  jonas: ['ledger'],
  priya: ['risk'],
  liam: ['mobile'],
  sofia: ['release'],
  chen: ['payments', 'platform'],
  omar: ['assurance']
};

export function demoTeamsOf(accountId: string): string[] {
  return TEAMS[accountId.slice(DEMO_ACCOUNT_PREFIX.length) as Person] ?? [];
}

/** Raw data in Jira's own shapes, so a fixture runs through the same extractor and checks as a real issue. */
export interface Fixture {
  summary: string;
  fields: Pick<RawIssue['fields'], 'assignee' | 'description' | 'attachment' | 'issuelinks' | 'fixVersions'>;
  histories: RawHistory[];
  pullRequests: { id: string; author: string }[];
  teams: Record<string, string[]>;
  policy: { reviewedAt: number; owners: string[] };
}

interface FixtureSpec {
  summary: string;
  implementer: Person;
  approver: Person | 'automation';
  daysAgo: number;
  noAttachment?: boolean;
  policyAgeDays?: number;
}

const SPECS: FixtureSpec[] = [
  { summary: 'Rotate the payment gateway keys', implementer: 'maya', approver: 'maya', daysAgo: 3 },
  { summary: 'Change the ledger rounding rule', implementer: 'jonas', approver: 'priya', daysAgo: 12 },
  { summary: 'Raise the fraud score threshold', implementer: 'priya', approver: 'jonas', daysAgo: 9 },
  { summary: 'Enable biometric login', implementer: 'liam', approver: 'sofia', daysAgo: 30 },
  { summary: 'Cache account balances in the app', implementer: 'liam', approver: 'sofia', daysAgo: 24 },
  { summary: 'Upgrade the push notification service', implementer: 'liam', approver: 'sofia', daysAgo: 16 },
  { summary: 'Add a spending insights screen', implementer: 'liam', approver: 'chen', daysAgo: 7 },
  { summary: 'Shorten the session timeout', implementer: 'priya', approver: 'omar', daysAgo: 20, noAttachment: true },
  {
    summary: 'Archive statements after seven years',
    implementer: 'sofia',
    approver: 'omar',
    daysAgo: 15,
    policyAgeDays: 520
  },
  { summary: 'Patch the TLS library', implementer: 'jonas', approver: 'automation', daysAgo: 5 },
  { summary: 'Split the card settlement job', implementer: 'maya', approver: 'chen', daysAgo: 11 },
  { summary: 'Add retries to the payout queue', implementer: 'sofia', approver: 'omar', daysAgo: 6 }
];

const DAY = 86_400_000;

function actor(name: FixtureSpec['approver']): RawUser {
  return { accountId: DEMO_ACCOUNT_PREFIX + name, accountType: name === 'automation' ? 'app' : 'atlassian' };
}

function buildFixture(spec: FixtureSpec, index: number, approvedStatus: string, now: number): Fixture {
  return {
    summary: spec.summary,
    fields: {
      assignee: actor(spec.implementer),
      description: `Demo change. ${spec.summary}.`,
      attachment: spec.noAttachment ? [] : [{ filename: 'test-report.pdf' }],
      issuelinks: [],
      fixVersions: []
    },
    histories: [
      {
        id: String(index + 1),
        created: now - spec.daysAgo * DAY,
        author: actor(spec.approver),
        items: [{ field: 'status', fromString: 'In Review', toString: approvedStatus }]
      }
    ],
    pullRequests: [{ id: `demo-pr-${index + 1}`, author: DEMO_ACCOUNT_PREFIX + spec.implementer }],
    teams: Object.fromEntries(Object.entries(TEAMS).map(([name, teams]) => [DEMO_ACCOUNT_PREFIX + name, teams])),
    policy: { reviewedAt: now - (spec.policyAgeDays ?? 60) * DAY, owners: ['demo:omar'] }
  };
}

export function buildFixtures(approvedStatus: string, now: number): Fixture[] {
  return SPECS.map((spec, index) => buildFixture(spec, index, approvedStatus, now));
}

export const LIVE_TICKET_SUMMARY = 'Your live ticket: approve this yourself';

/** Presents a fixture's made-up graph data in the same form as cached Teamwork Graph facts. */
export function fixtureFacts(fixture: Fixture, pseudonym: (accountId: string) => string) {
  const fetchedAt = fixture.policy.reviewedAt;
  const teamsByPs = new Map(Object.entries(fixture.teams).map(([account, teams]) => [pseudonym(account), teams]));
  const known = <T>(value: T): Fact<T> => ({ status: 'ok', value, fetchedAt });
  return {
    pullRequests: known<PullRequest[]>(
      fixture.pullRequests.map((pr) => ({ id: pr.id, authorPs: pseudonym(pr.author) }))
    ),
    teamsOf: (ps: string | null) => known(teamsByPs.get(ps ?? '') ?? []),
    custody: known<PolicyCustody>({ owners: fixture.policy.owners.map(pseudonym), contributors: [] })
  };
}
