import type { FactStatus } from '../engine/types';

export interface GraphResponse {
  status: number;
  body: {
    data?: Record<string, unknown> | null;
    errors?: { message?: string; extensions?: { classification?: string; statusCode?: number } }[];
  };
}

/** Sends one GraphQL request as the person using the app. The graph cannot be read any other way. */
export type GraphTransport = (query: string, variables: Record<string, string | null>) => Promise<GraphResponse>;

export interface GraphResult<Node> {
  status: FactStatus;
  nodes: Node[];
}

interface Connection<Node> {
  edges?: ({ node?: Node | null } | null)[] | null;
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null } | null;
}

const MAX_PAGES = 20;
const MAX_ATTEMPTS = 3;

/** Some failures arrive as HTTP 200 with an errors array, so both places are inspected. */
export function classifyFailure(response: GraphResponse): Exclude<FactStatus, 'ok' | 'empty'> | null {
  const errors = response.body.errors ?? [];
  if (response.status < 400 && errors.length === 0) return null;
  const codes = [response.status, ...errors.map((error) => error.extensions?.statusCode)];
  const text = errors.map((error) => `${error.message ?? ''} ${error.extensions?.classification ?? ''}`).join(' ');
  if (codes.includes(429) || /rate.?limit|too many requests/i.test(text)) return 'rate_limited';
  if (codes.includes(401) || /consent|unauthenticated/i.test(text)) return 'consent_missing';
  if (codes.includes(403) || /scope|forbidden|not authori[sz]ed/i.test(text)) return 'scope_missing';
  return 'error';
}

function isConsentError(error: unknown): boolean {
  return error instanceof Error && error.name === 'NEEDS_AUTHENTICATION_ERR';
}
