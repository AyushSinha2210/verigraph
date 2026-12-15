import { useState } from 'preact/hooks';
import type { ApprovalGraph, GraphEdge } from '../../../../src/services/overview';
import { nameOf, plural } from '../lib/format';
import { REASONS } from '../lib/labels';

const WIDTH = 720;
const HEIGHT = 440;
const NODE = 9;

interface Point {
  x: number;
  y: number;
}

/** A fixed ring keeps every person in the same place between visits, unlike a force layout. */
export function layout(people: readonly string[]): Map<string, Point> {
  const step = (2 * Math.PI) / Math.max(people.length, 1);
  return new Map(
    people.map((person, i) => {
      const angle = i * step - Math.PI / 2;
      return [person, { x: WIDTH / 2 + Math.cos(angle) * 220, y: HEIGHT / 2 + Math.sin(angle) * 165 }];
    })
  );
}

/** Bends each line to its own side, so the two directions of a reciprocal pair stay apart. */
export function edgePath(from: Point, to: Point): { path: string; label: Point } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = { x: (from.x + to.x) / 2 - (dy / length) * 28, y: (from.y + to.y) / 2 + (dx / length) * 28 };
  const trim = (point: Point, distance: number): Point => {
    const gap = Math.hypot(bend.x - point.x, bend.y - point.y) || 1;
    return { x: point.x + ((bend.x - point.x) / gap) * distance, y: point.y + ((bend.y - point.y) / gap) * distance };
  };
  const start = trim(from, NODE + 3);
  const end = trim(to, NODE + 8);
  const r = (value: number) => Math.round(value * 10) / 10;
  return {
    path: `M${r(start.x)} ${r(start.y)} Q${r(bend.x)} ${r(bend.y)} ${r(end.x)} ${r(end.y)}`,
    label: { x: (start.x + 2 * bend.x + end.x) / 4, y: (start.y + 2 * bend.y + end.y) / 4 }
  };
}

const toneOf = (edge: GraphEdge) =>
  edge.flag === null ? 'plain' : edge.flag === 'approver_concentration' ? 'concentration' : 'ring';

const TONES = [
  { tone: 'ring', label: 'Approval ring or trade' },
  { tone: 'concentration', label: 'One approver signs off most changes' },
  { tone: 'plain', label: 'No pattern found' }
] as const;

function Marker({ tone }: { tone: string }) {
  return (
    <marker id={`arrow-${tone}`} viewBox="0 0 8 8" refX="5" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto">
      <path d="M0 0 8 4 0 8Z" class={`arrow-${tone}`} />
    </marker>
  );
}

function Legend({ edges }: { edges: readonly GraphEdge[] }) {
  return (
    <ul class="legend">
      {TONES.filter(({ tone }) => edges.some((edge) => toneOf(edge) === tone)).map(({ tone, label }) => (
        <li>
          <svg width="26" height="8" aria-hidden="true">
            <path d="M1 4H25" class={`edge edge-${tone}`} stroke-width="2" />
          </svg>
          {label}
        </li>
      ))}
      {edges.some((edge) => edge.sameTeam) && (
        <li>
          <svg width="26" height="8" aria-hidden="true">
            <path d="M1 4H25" class="edge edge-plain edge-team" stroke-width="2" />
          </svg>
          Same team
        </li>
      )}
    </ul>
  );
}
