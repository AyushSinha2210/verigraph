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
