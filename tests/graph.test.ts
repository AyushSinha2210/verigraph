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

  it('separates an empty answer from a failed one', async () => {
    expect(await replay(page([])).client.collect('f', 'q', 'x')).toEqual({ status: 'empty', nodes: [] });
    expect((await replay({ status: 200, body: {} }).client.collect('f', 'q', 'x')).status).toBe('error');
  });

  it('spots failures that arrive with HTTP 200', () => {
    expect(classifyFailure(failure('DataFetchingException: rate limit exceeded'))).toBe('rate_limited');
    expect(classifyFailure(failure('Missing scope read:graph:team'))).toBe('scope_missing');
    expect(classifyFailure(failure('boom'))).toBe('error');
    expect(classifyFailure(page(['a']))).toBeNull();
  });

  it('retries rate limits and nothing else', async () => {
    const limited = replay(failure('rate limit'), page(['a']));
    expect((await limited.client.collect('f', 'q', 'x')).status).toBe('ok');
    const broken = replay(failure('boom'), page(['a']));
    expect((await broken.client.collect('f', 'q', 'x')).status).toBe('error');
    expect(broken.requests).toHaveLength(1);
  });

  it('gives up after three rate limits', async () => {
    const { client, requests } = replay(failure('rate limit'), failure('rate limit'), failure('rate limit'));
    expect((await client.collect('f', 'q', 'x')).status).toBe('rate_limited');
    expect(requests).toHaveLength(3);
  });

  it('throws away a list that could not be read to the end', async () => {
    const { client } = replay(page(['a'], 'c1'), failure('boom'));
    expect(await client.collect('f', 'q', 'x')).toEqual({ status: 'error', nodes: [] });
  });

  it('reports missing consent while reading but lets connect raise it', async () => {
    const consent = Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });
    expect((await replay(consent).client.collect('f', 'q', 'x')).status).toBe('consent_missing');
    await expect(replay(consent).client.connect()).rejects.toBe(consent);
  });
});

describe('graph queries', () => {
  it.each(Object.entries(QUERIES))('%s has a prefixed name, paging and the page limit', (_name, { query }) => {
    expect(query).toMatch(/^query verigraph_\w+\(/);
    expect(query).toContain('first: 25');
    expect(query).toContain('pageInfo { hasNextPage endCursor }');
  });
});

describe('graph facts', () => {
  it('stores pseudonyms, asks once per person and limits parallel requests', async () => {
    let active = 0;
    let peak = 0;
    const asked: string[] = [];
    const client = new GraphClient(async (query, { id }) => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      const field = Object.values(QUERIES).find((entry) => query.includes(entry.field))!.field;
      asked.push(`${field} ${id}`);
      const node = { id: 'n1', accountId: 'acc-1', author: { accountId: 'acc-1' } };
      return { status: 200, body: { data: { [field]: { edges: [{ node }], pageInfo: { hasNextPage: false } } } } };
    }, noSleep);
    const people = new Pseudonymiser('s'.repeat(32));
    const records = await fetchGraphFacts(
      client,
      { cloudId: 'c', issueIds: ['1', '2'], accountIds: ['acc-1', 'acc-1'], policyPageAris: ['p', 'p'] },
      people
    );
    expect(records).toHaveLength(6);
    expect(new Set(asked).size).toBe(asked.length);
    expect(JSON.stringify(records)).not.toContain('acc-1');
    expect(peak).toBeLessThanOrEqual(3);
  });
});
