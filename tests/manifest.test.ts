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
});
