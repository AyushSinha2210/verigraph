import kvs from '@forge/kvs';
import { randomBytes } from 'node:crypto';
import { forgeDb } from '../data/forgeDb';
import { getMeta } from '../data/meta';
import { SCHEMA_VERSION } from '../data/migrations';
import { jiraAsApp } from '../jira/forgeJira';
import type { Ctx } from '../services/context';

const SALT_KEY = 'pseudonym-salt';

let cachedSalt: { installation: string; salt: string } | undefined;
