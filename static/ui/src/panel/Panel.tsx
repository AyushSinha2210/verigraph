import { router } from '@forge/bridge';
import { useState } from 'preact/hooks';
import type { CheckResult, Evaluation } from '../../../../src/engine/types';
import type { IssueView } from '../../../../src/services/issueView';
import { Button, DemoTag, Loading, Notice, VerdictBadge } from '../components/ui';
import { call } from '../lib/call';
import { useAction, useLoad } from '../lib/hooks';
import { CHECK_NAMES, explain } from '../lib/labels';
import { ProofDrawer } from './ProofDrawer';

const ORDER = { FAIL: 0, DRIFT: 1, UNVERIFIED: 2, PASS: 3 };
