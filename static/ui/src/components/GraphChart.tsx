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

export function GraphChart({ graph }: { graph: ApprovalGraph }) {
  const [active, setActive] = useState<GraphEdge | null>(null);
  const name = (person: string) => nameOf(graph.names, person);
  const people = [...new Set(graph.edges.flatMap((edge) => [edge.implementerPs, edge.approverPs]))].sort((a, b) =>
    name(a).localeCompare(name(b))
  );
  const points = layout(people);
  const describe = (edge: GraphEdge) =>
    `${name(edge.approverPs)} approved ${plural(edge.count, 'change')} by ${name(edge.implementerPs)}. ${
      edge.flag ? REASONS[edge.flag] : 'No pattern found.'
    }${edge.sameTeam ? ' They share a team.' : ''}`;
  // Flagged lines are drawn last so that ordinary ones never cover them.
  const edges = [...graph.edges].sort((a, b) => Number(a.flag !== null) - Number(b.flag !== null));

  return (
    <figure class="graph">
      <Legend edges={edges} />
      <div class="graph-scroll">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="Who approves whose changes">
          <defs>
            {TONES.map(({ tone }) => (
              <Marker tone={tone} />
            ))}
          </defs>
          {edges.map((edge) => {
            const { path, label } = edgePath(points.get(edge.implementerPs)!, points.get(edge.approverPs)!);
            const tone = toneOf(edge);
            const faded = active !== null && active !== edge;
            return (
              <g
                class={faded ? 'faded' : undefined}
                tabIndex={0}
                role="img"
                aria-label={describe(edge)}
                onPointerEnter={() => setActive(edge)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(edge)}
                onBlur={() => setActive(null)}
              >
                <path d={path} class="edge-hit" />
                <path
                  d={path}
                  class={`edge edge-${tone} ${edge.sameTeam ? 'edge-team' : ''}`}
                  stroke-width={Math.min(2 + (edge.count - 1) * 0.75, 6)}
                  marker-end={`url(#arrow-${tone})`}
                />
                {edge.count > 1 && (
                  <text x={label.x} y={label.y} class="edge-count">
                    {edge.count}
                  </text>
                )}
              </g>
            );
          })}
          {people.map((person) => {
            const { x, y } = points.get(person)!;
            const side = Math.abs(x - WIDTH / 2) < 110 ? 'middle' : x > WIDTH / 2 ? 'start' : 'end';
            const offset = side === 'middle' ? 0 : side === 'start' ? NODE + 7 : -(NODE + 7);
            const lift = side !== 'middle' ? 4 : y < HEIGHT / 2 ? -(NODE + 8) : NODE + 18;
            const related = !active || active.implementerPs === person || active.approverPs === person;
            return (
              <g class={related ? undefined : 'faded'}>
                <circle cx={x} cy={y} r={NODE} class="node" />
                <text x={x + offset} y={y + lift} text-anchor={side} class="node-name">
                  {name(person)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption aria-live="polite">
        {active ? describe(active) : 'Each arrow points from the person who did the work to the person who approved it.'}
      </figcaption>
    </figure>
  );
}
