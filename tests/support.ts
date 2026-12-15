import { DatabaseSync } from 'node:sqlite';
import { seedControls } from '../src/data/controls';
import type { Db, SqlValue } from '../src/data/db';
import { MIGRATIONS } from '../src/data/migrations';
import { DEFAULT_SETTINGS, type ProjectSettings, saveSettings } from '../src/data/settings';
import type { RawHistory, RawUser } from '../src/engine/raw';
import type { Control, Evidence, GraphFacts, Policy } from '../src/engine/types';
import { type Jira, JiraError, type Method } from '../src/jira/client';
import type { Ctx } from '../src/services/context';

export const NOW = Date.UTC(2026, 11, 15, 12);
export const DAY = 86_400_000;
export const PROJECT = 'PAY';
