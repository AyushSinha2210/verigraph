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
