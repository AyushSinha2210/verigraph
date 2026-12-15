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
