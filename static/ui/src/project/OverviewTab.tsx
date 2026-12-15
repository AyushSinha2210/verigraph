import { router } from '@forge/bridge';
import { useState } from 'preact/hooks';
import type { CoverageRow, Overview, Readiness } from '../../../../src/services/overview';
import { LaneSwitch } from '../components/LaneSwitch';
import { VerdictBar } from '../components/VerdictBar';
import { Button, Loading, Notice, Section, Table } from '../components/ui';
import { call } from '../lib/call';
import { formatDateTime, plural } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { CHECK_NAMES, REASONS } from '../lib/labels';
import type { TabProps } from './App';
import { GraphConnect } from './GraphConnect';

function Score({ readiness, snapshot }: { readiness: Readiness; snapshot: Overview['snapshot'] }) {
  return (
    <div class="score">
      <div>
        <p class="score-value">{readiness.percent === null ? '–' : `${readiness.percent}%`}</p>
        <p class="hint">
          {readiness.percent === null ? 'No approved or finished changes yet' : 'of control results pass'}
        </p>
      </div>
      <VerdictBar counts={readiness.counts} />
      <p class="hint">
        {snapshot
          ? `Snapshot ${snapshot.seq}, ${formatDateTime(snapshot.createdAt)}${snapshot.anchorRef ? ', recorded in Jira' : ', not recorded in Jira yet'}`
          : 'No snapshot yet'}
      </p>
    </div>
  );
}
