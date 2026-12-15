import { useState } from 'preact/hooks';
import type { Sample } from '../../../../src/data/samples';
import { Button, Loading, Notice, Section } from '../components/ui';
import { call } from '../lib/call';
import { formatDate, fromDateInput, plural, shortHash, toDateInput } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import type { TabProps } from './App';

const DAY = 86_400_000;
