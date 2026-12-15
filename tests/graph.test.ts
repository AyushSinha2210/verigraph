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
