import api from '@forge/api';
import { GraphClient, type GraphResponse } from './client';

export const graphAsUser = new GraphClient(async (query, variables) => {
  const response = await api.asUser().requestTeamworkGraph(query, variables);
  const body = (await response.json().catch(() => ({}))) as GraphResponse['body'];
  return { status: response.status, body };
});
