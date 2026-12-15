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

async function fetchPullRequests(
  graph: GraphClient,
  cloudId: string,
  issueId: string,
  people: Pseudonymiser
): Promise<FactRecord> {
  const { field, query } = QUERIES.pullRequests;
  const { status, nodes } = await graph.collect<PullRequestNode>(field, query, ari.issue(cloudId, issueId));
  const value: PullRequest[] = nodes.map((pr) => ({
    id: pr.id,
    authorPs: pr.author?.accountId ? people.of(pr.author.accountId) : null
  }));
  return { subjectKey: subject.issue(issueId), factType: 'pull_requests', status, value };
}

async function fetchDeployments(graph: GraphClient, cloudId: string, issueId: string): Promise<FactRecord> {
  const { field, query } = QUERIES.deployments;
  const { status, nodes } = await graph.collect<{ id: string }>(field, query, ari.issue(cloudId, issueId));
  return {
    subjectKey: subject.issue(issueId),
    factType: 'deployments',
    status,
    value: nodes.map((deployment) => deployment.id)
  };
}

async function fetchCustody(graph: GraphClient, pageAri: string, people: Pseudonymiser): Promise<FactRecord> {
  const owners = await graph.collect<UserNode>(QUERIES.policyOwners.field, QUERIES.policyOwners.query, pageAri);
  const contributors = await graph.collect<UserNode>(
    QUERIES.policyContributors.field,
    QUERIES.policyContributors.query,
    pageAri
  );
  const toPseudonyms = (nodes: UserNode[]) =>
    nodes.flatMap((user) => (user.accountId ? [people.of(user.accountId)] : []));
  const value: PolicyCustody = {
    owners: toPseudonyms(owners.nodes),
    contributors: toPseudonyms(contributors.nodes)
  };
  // Ownership decides the check. Contributors only add context, so their status is not reported.
  return { subjectKey: subject.page(pageAri), factType: 'policy_custody', status: owners.status, value };
}

/** The graph allows only a few calls per second, so a small pool is faster than bursts plus retries. */
const CONCURRENCY = 3;

async function runPool<T>(tasks: (() => Promise<T>)[]): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await tasks[index]!();
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, worker));
  return results;
}

/** Fetches each subject once, however many issues refer to it. */
export function fetchGraphFacts(
  graph: GraphClient,
  targets: EnrichTargets,
  people: Pseudonymiser
): Promise<FactRecord[]> {
  const { cloudId } = targets;
  return runPool([
    ...[...new Set(targets.accountIds)].map((id) => () => fetchTeams(graph, id, people)),
    ...targets.issueIds.map((id) => () => fetchPullRequests(graph, cloudId, id, people)),
    ...targets.issueIds.map((id) => () => fetchDeployments(graph, cloudId, id)),
    ...[...new Set(targets.policyPageAris)].map((page) => () => fetchCustody(graph, page, people))
  ]);
}
