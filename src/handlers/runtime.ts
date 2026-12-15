import kvs from '@forge/kvs';
import { randomBytes } from 'node:crypto';
import { forgeDb } from '../data/forgeDb';
import { getMeta } from '../data/meta';
import { SCHEMA_VERSION } from '../data/migrations';
import { jiraAsApp } from '../jira/forgeJira';
import type { Ctx } from '../services/context';

const SALT_KEY = 'pseudonym-salt';

let cachedSalt: { installation: string; salt: string } | undefined;

/**
 * Every pseudonym depends on this value, so it is created once and never replaced.
 * FAIL_IF_EXISTS settles the race between two first runs: the loser reads the winner's salt.
 */
async function loadSalt(): Promise<string> {
  const existing = await kvs.getSecret<string>(SALT_KEY);
  if (existing) return existing;
  try {
    await kvs.setSecret(SALT_KEY, randomBytes(32).toString('hex'), { keyPolicy: 'FAIL_IF_EXISTS' });
  } catch (error) {
    if (!(await kvs.getSecret<string>(SALT_KEY))) throw error;
  }
  return (await kvs.getSecret<string>(SALT_KEY))!;
}
