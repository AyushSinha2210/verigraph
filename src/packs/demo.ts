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
