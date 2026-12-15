import type { Pseudonymiser } from '../core/pseudonym';
import type { FactRecord } from '../data/facts';
import { subject } from '../data/facts';
import type { PolicyCustody, PullRequest } from '../engine/types';
import type { GraphClient } from './client';
import { type PullRequestNode, QUERIES, type UserNode, ari } from './queries';

export interface EnrichTargets {
  cloudId: string;
  issueIds: string[];
  accountIds: string[];
  policyPageAris: string[];
}

async function fetchTeams(graph: GraphClient, accountId: string, people: Pseudonymiser): Promise<FactRecord> {
  const { field, query } = QUERIES.userTeams;
  const { status, nodes } = await graph.collect<{ id: string }>(field, query, ari.user(accountId));
  return {
    subjectKey: subject.user(people.of(accountId)),
    factType: 'teams',
    status,
    value: nodes.map((team) => team.id)
  };
}
