import { describe, expect, it, vi } from 'vitest';
import type { AuditPack } from '../src/core/pack';
import type { CheckResult, Evaluation } from '../src/engine/types';

vi.mock('@forge/bridge', () => ({}));

const { edgePath, layout } = await import('../static/ui/src/components/GraphChart');
const { packToCsv } = await import('../static/ui/src/lib/exportPack');
const { fromDateInput, nameOf, plural, toDateInput } = await import('../static/ui/src/lib/format');
const { explain } = await import('../static/ui/src/lib/labels');
const { parsePack } = await import('../static/ui/src/lib/parsePack');
const { uniqueChecks } = await import('../static/ui/src/panel/Panel');

describe('approval graph drawing', () => {
  it('gives every person a separate place inside the drawing', () => {
    const points = [...layout(Array.from({ length: 12 }, (_, i) => `p${i}`)).values()];
    expect(new Set(points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)).size).toBe(12);
    for (const { x, y } of points) {
      expect(x).toBeGreaterThan(100);
      expect(x).toBeLessThan(620);
      expect(y).toBeGreaterThan(20);
      expect(y).toBeLessThan(420);
    }
  });

  it('keeps the two directions of a pair apart', () => {
    const a = { x: 100, y: 100 };
    const b = { x: 300, y: 100 };
    expect(edgePath(a, b).label.y).toBeGreaterThan(100);
    expect(edgePath(b, a).label.y).toBeLessThan(100);
  });
});

describe('issue panel', () => {
  const evaluation = (controlCode: string, ...checks: CheckResult[]): Evaluation => ({
    controlCode,
    result: 'PASS',
    checks
  });

  it('lists a shared check once, with the worst result first', () => {
    const checks = uniqueChecks([
      evaluation('A', { id: 'GATES', verdict: 'PASS', reason: null }, { id: 'I1', verdict: 'PASS', reason: null }),
      evaluation('B', { id: 'GATES', verdict: 'FAIL', reason: 'missing_evidence' })
    ]);
    expect(checks.map((check) => `${check.id} ${check.verdict}`)).toEqual(['GATES FAIL', 'I1 PASS']);
  });
});

describe('wording', () => {
  it('puts names into reasons and shows erased people by pseudonym', () => {
    const check: CheckResult = {
      id: 'I4',
      verdict: 'FAIL',
      reason: 'reciprocal_approvals',
      detail: { actors: ['p_aaaaaaaa', 'p_bbbbbbbb'] }
    };
    expect(explain(check, { p_aaaaaaaa: 'Ana' })).toBe('Ana and Erased person bbbbbb approve each other’s changes.');
  });

  it('counts in singular and plural', () => {
    expect([plural(1, 'change'), plural(2, 'change')]).toEqual(['1 change', '2 changes']);
    expect(nameOf({}, 'p_0123456789')).toBe('Erased person 012345');
  });

  it('round-trips date inputs in local time', () => {
    expect(toDateInput(fromDateInput('2026-03-29')!)).toBe('2026-03-29');
    expect(fromDateInput('2026-03-29', true)! - fromDateInput('2026-03-29')!).toBeGreaterThan(80_000_000);
    expect(fromDateInput('')).toBeNull();
  });
});

describe('audit pack files', () => {
  const pack: AuditPack = {
    format: 'verigraph-pack/1',
    projectKey: 'PAY',
    generatedAt: 0,
    ledgerIssueKey: null,
    snapshots: [],
    leafRanges: [],
    leaves: {},
    anchors: [],
    samples: []
  };

  it('exports a header even without results', () => {
    expect(packToCsv(pack).split('\r\n')[0]).toContain('issue,control,result');
  });

  it('accepts a pack and refuses other JSON', () => {
    expect(parsePack(JSON.stringify(pack))).toEqual(pack);
    expect(() => parsePack('{"format":"verigraph-pack/1"}')).toThrow();
    expect(() => parsePack('[]')).toThrow();
  });
});
