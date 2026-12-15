import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { LEDGER_FIELD_KEY } from '../src/jira/ledger';

const source = readFileSync('manifest.yml', 'utf8');
const { modules } = parse(source);
/** The Rovo metadata is commented out until the Forge CLI accepts it, but it must be ready to use. */
const rovo = parse(/^ {2}# rovo:\n(?: {2}# .*\n)+/m.exec(source)![0].replaceAll(/^ {2}# /gm, '')).rovo;

describe('manifest', () => {
  it('points every function at an exported handler', () => {
    const exported = readFileSync('src/index.ts', 'utf8');
    for (const { handler } of modules.function) expect(exported).toMatch(new RegExp(`\\b${handler.split('.')[1]}\\b`));
  });

  it('only refers to functions and actions that exist', () => {
    const functions = new Set(modules.function.map((entry: { key: string }) => entry.key));
    const actions = new Set(modules.action.map((entry: { key: string }) => entry.key));
    const used = [...modules.action, ...modules.trigger, ...modules.scheduledTrigger, ...modules.consumer];
    for (const entry of used) expect(functions).toContain(entry.function);
    for (const key of [...modules['rovo:mcp'][0].tools, ...modules['rovo:agent'][0].actions]) {
      expect(actions).toContain(key);
    }
  });

  it('keeps Rovo actions read-only', () => {
    for (const action of modules.action) expect(action.actionVerb).toBe('GET');
  });

  it('stays inside the Rovo metadata limits', () => {
    expect(rovo.tag.length).toBeLessThanOrEqual(8);
    expect(rovo.description.length).toBeLessThanOrEqual(100);
    expect(rovo.keywords.join('').length).toBeLessThanOrEqual(50);
    expect(modules['rovo:agent'][0].name.length).toBeLessThanOrEqual(30);
  });

  it('ignores its own issue events', () => {
    const events = modules.trigger.find((entry: { key: string }) => entry.key === 'issue-events');
    expect(events.filter.ignoreSelf).toBe(true);
  });

  it('declares the ledger field as read-only under the key the code looks for', () => {
    expect(modules['jira:customField'][0]).toMatchObject({ key: LEDGER_FIELD_KEY, readOnly: true });
  });

  it('names the skill after its folder and lists its tools', () => {
    const { source: folder, dependencies } = modules['rovo:skill'][0];
    const skill = readFileSync(`${folder.dir}/SKILL.md`, 'utf8');
    const front = parse(skill.split('---')[1]!);
    expect(folder.dir.endsWith(`/${front.name}`)).toBe(true);
    expect(front['allowed-tools'].split(' ')).toEqual(dependencies.tools);
    expect(existsSync(`${folder.dir}/references/checks.md`)).toBe(true);
  });
});

describe('workflow validator expression', () => {
  const { expression } = modules['jira:workflowValidator'][0];
  const updated = new Date(1000);
  /** The expression only uses syntax that Jira expressions share with JavaScript. */
  const validate = (gate: unknown) =>
    new Function('issue', `return ${expression}`)({ updated, properties: { 'verigraph.gate': gate } });

  it('blocks when the gate is missing', () => {
    expect(validate(null)).toContain('has not checked');
  });

  it('blocks when the issue changed after the check', () => {
    expect(validate({ result: 'PASS', issueUpdated: 999 })).toContain('changed after');
  });

  it('blocks a failed gate and repeats its reason', () => {
    expect(validate({ result: 'FAIL', issueUpdated: 1000, summary: 'nobody is assigned' })).toContain('nobody is assigned');
  });

  it('allows only a current pass', () => {
    expect(validate({ result: 'PASS', issueUpdated: 1000 })).toBe(true);
  });
});
