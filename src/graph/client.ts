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

export class GraphClient {
  readonly #transport: GraphTransport;
  readonly #sleep: (ms: number) => Promise<void>;

  constructor(
    transport: GraphTransport,
    sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  ) {
    this.#transport = transport;
    this.#sleep = sleep;
  }

  /** Lets the consent error through on purpose: Forge shows its consent screen when it sees one. */
  async connect(): Promise<boolean> {
    const response = await this.#transport('query verigraph_echo { echo(myString: "verigraph") }', {});
    return classifyFailure(response) === null;
  }

  /** Reads every page of a curated query. A partly read list is reported as failed, never as complete. */
  async collect<Node>(field: string, query: string, id: string): Promise<GraphResult<Node>> {
    const nodes: Node[] = [];
    let after: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const result: { status: FactStatus; connection?: Connection<Node> } = await this.#page<Node>(field, query, {
        id,
        after
      });
      if (!result.connection) return { status: result.status, nodes: [] };
      for (const edge of result.connection.edges ?? []) if (edge?.node) nodes.push(edge.node);
      if (!result.connection.pageInfo?.hasNextPage) return { status: nodes.length > 0 ? 'ok' : 'empty', nodes };
      after = result.connection.pageInfo.endCursor ?? null;
      if (!after) break;
    }
    return { status: 'error', nodes: [] };
  }

  async #page<Node>(
    field: string,
    query: string,
    variables: Record<string, string | null>
  ): Promise<{ status: FactStatus; connection?: Connection<Node> }> {
    for (let attempt = 1; ; attempt++) {
      let response: GraphResponse;
      try {
        response = await this.#transport(query, variables);
      } catch (error) {
        return { status: isConsentError(error) ? 'consent_missing' : 'error' };
      }
      const failure = classifyFailure(response);
      if (failure === 'rate_limited' && attempt < MAX_ATTEMPTS) {
        await this.#sleep(500 * 2 ** attempt);
        continue;
      }
      if (failure) return { status: failure };
      const connection = response.body.data?.[field] as Connection<Node> | null | undefined;
      return connection ? { status: 'ok', connection } : { status: 'error' };
    }
  }
}
