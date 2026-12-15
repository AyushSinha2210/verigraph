import type { ProjectSettings } from '../data/settings';
import { deleteMeta, getMeta, setMeta } from '../data/meta';
import { type Ctx, UserError } from './context';

const key = (projectKey: string) => `tamper:${projectKey}`;

export async function isTampered(ctx: Ctx, projectKey: string): Promise<boolean> {
  return (await getMeta(ctx.db, key(projectKey))) !== null;
}

/** Turns a demo failure into a pass behind the app's back, to show that Verify notices. */
export async function tamperDemo(ctx: Ctx, projectKey: string, settings: ProjectSettings): Promise<void> {
  if (!settings.tamperDemoEnabled) throw new UserError('Turn on the tamper demo in Settings first.');
  if (await isTampered(ctx, projectKey)) return;
  const [target] = await ctx.db.query<{ leaf_hash: string; leaf_json: string }>(
    `SELECT l.leaf_hash, l.leaf_json FROM evaluations e
     JOIN snapshot_leaves s ON s.project_key = e.project_key AND s.leaf_hash = e.leaf_hash
     JOIN leaves l ON l.leaf_hash = e.leaf_hash
     WHERE e.project_key = ? AND e.is_fixture = 1 AND e.result = 'FAIL'
     ORDER BY e.issue_key, e.control_code LIMIT 1`,
    [projectKey]
  );
  if (!target) throw new UserError('Seed the demo first. Only demo results can be altered.');
  // The backup is stored before the change, so a crash can always be undone.
  await setMeta(ctx.db, key(projectKey), JSON.stringify(target));
  await ctx.db.query('UPDATE leaves SET leaf_json = ? WHERE leaf_hash = ?', [
    target.leaf_json.replaceAll('"FAIL"', '"PASS"'),
    target.leaf_hash
  ]);
}
