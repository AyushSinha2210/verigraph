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
