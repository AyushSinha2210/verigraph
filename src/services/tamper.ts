import type { ProjectSettings } from '../data/settings';
import { deleteMeta, getMeta, setMeta } from '../data/meta';
import { type Ctx, UserError } from './context';

const key = (projectKey: string) => `tamper:${projectKey}`;

export async function isTampered(ctx: Ctx, projectKey: string): Promise<boolean> {
  return (await getMeta(ctx.db, key(projectKey))) !== null;
}
