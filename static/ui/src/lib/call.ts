import { invoke } from '@forge/bridge';
import type { Api, ApiName, ApiResult } from '../../../../src/api';

/** Calls the backend and turns a refused call into an Error with a message the reader can act on. */
export async function call<Name extends ApiName>(
  name: Name,
  ...[input]: Api[Name][0] extends void ? [] : [Api[Name][0]]
): Promise<Api[Name][1]> {
  const result = (await invoke(name, (input ?? {}) as Record<string, unknown>)) as ApiResult<Name>;
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
