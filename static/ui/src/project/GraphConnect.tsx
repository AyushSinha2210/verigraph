import { useState } from 'preact/hooks';
import { Button, Notice } from '../components/ui';
import { call } from '../lib/call';
import { plural } from '../lib/format';
import { useAction } from '../lib/hooks';

const STATUS_TEXT: Record<string, string> = {
  ok: 'found',
  empty: 'empty',
  scope_missing: 'not allowed by an admin',
  consent_missing: 'without consent',
  rate_limited: 'skipped because the graph was busy',
  error: 'failed'
};
