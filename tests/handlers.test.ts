import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATIONS, SCHEMA_VERSION } from '../src/data/migrations';
import { saveScope } from '../src/data/controls';
import { evaluateKeys } from '../src/services/scan';
import { seedDemo } from '../src/services/seed';
import { PROJECT, type TestContext, createTestContext, person } from './support';

const state = vi.hoisted(() => ({ ctx: null as unknown, ready: true, pushed: [] as { body: unknown }[] }));
