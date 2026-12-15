import { render } from 'preact';
import { useState } from 'preact/hooks';
import { type AuditPack, type PackCheck, verifyPack } from '../../../../src/core/pack';
import { CheckList } from '../components/CheckList';
import { Notice, Table } from '../components/ui';
import { formatDateTime, shortHash } from '../lib/format';
import { parsePack } from '../lib/parsePack';
import '../styles.css';

interface Outcome {
  pack: AuditPack;
  result: { ok: boolean; checks: PackCheck[] };
}
