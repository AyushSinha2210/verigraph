/** Curated queries return at most 25 rows per page, and operation names must start with the app's name. */
function curated(operation: string, field: string, argument: string, selection: string) {
  return {
    field,
    query: `query verigraph_${operation}($id: ID!, $after: String) {
  ${field}(${argument}: $id, first: 25, after: $after) {
    edges { node { __typename ${selection} } }
    pageInfo { hasNextPage endCursor }
  }
}`
  };
}

export const QUERIES = {
  userTeams: curated('userTeams', 'atlassianUserInTeams', 'userId', '... on AtlassianTeam { id }'),
  pullRequests: curated(
    'pullRequests',
    'jiraWorkItemLinkedExternalPullRequests',
    'id',
    '... on ExternalPullRequest { id author { __typename ... on AtlassianUser { accountId } } }'
  ),
  deployments: curated(
    'deployments',
    'jiraWorkItemLinkedExternalDeployments',
    'id',
    '... on ExternalDeployment { id }'
  ),
  policyOwners: curated('policyOwners', 'confluencePageOwners', 'id', '... on AtlassianUser { accountId }'),
  policyContributors: curated(
    'policyContributors',
    'confluencePageContributors',
    'id',
    '... on AtlassianUser { accountId }'
  )
};

export interface PullRequestNode {
  id: string;
  author?: { accountId?: string } | null;
}

export interface UserNode {
  accountId?: string;
}

export const ari = {
  user: (accountId: string) => `ari:cloud:identity::user/${accountId}`,
  issue: (cloudId: string, issueId: string) => `ari:cloud:jira:${cloudId}:issue/${issueId}`
};
