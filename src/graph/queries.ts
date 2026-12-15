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
