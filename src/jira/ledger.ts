import { type AnchorEntry, type AnchorMessage, compareHistoryIds, formatAnchor, parseAnchor } from '../core/anchor';
import type { Db } from '../data/db';
import { getMeta, setMeta } from '../data/meta';
import { actorKind } from '../engine/extract';
import { type RawHistory, toEpoch, toLabel } from '../engine/raw';
import { type Jira, JiraError } from './client';
import { defaultIssueType, toAdf } from './project';

/** Module key of the read-only custom field in manifest.yml. */
export const LEDGER_FIELD_KEY = 'ledger-anchor';
