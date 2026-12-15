import { describe, expect, it } from 'vitest';
import { Pseudonymiser } from '../src/core/pseudonym';
import { GraphClient, type GraphResponse, type GraphTransport, classifyFailure } from '../src/graph/client';
import { fetchGraphFacts } from '../src/graph/enrich';
import { QUERIES } from '../src/graph/queries';

const noSleep = async () => {};

const page = (ids: string[], endCursor: string | null = null): GraphResponse => ({
  status: 200,
  body: {
    data: { f: { edges: ids.map((id) => ({ node: { id } })), pageInfo: { hasNextPage: endCursor !== null, endCursor } } }
  }
});

const failure = (message: string, status = 200): GraphResponse => ({ status, body: { errors: [{ message }] } });

/** Replays the given responses in order and records the variables of each request. */
function replay(...responses: (GraphResponse | Error)[]) {
  const requests: Record<string, string | null>[] = [];
  const transport: GraphTransport = async (_query, variables) => {
    requests.push(variables);
    const next = responses.shift();
    if (!next || next instanceof Error) throw next ?? new Error('Unexpected request');
    return next;
  };
  return { client: new GraphClient(transport, noSleep), requests };
}

describe('graph client', () => {
  it('reads every page', async () => {
    const { client, requests } = replay(page(['a'], 'c1'), page(['b'], 'c2'), page(['c']));
    const result = await client.collect<{ id: string }>('f', 'q', 'x');
    expect(result.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c']);
    expect(requests.map((variables) => variables.after)).toEqual([null, 'c1', 'c2']);
  });
});
