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
