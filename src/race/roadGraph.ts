import { closest, roadSegments, type District, type XY } from '../lib/district.ts';
import { limits } from '../../server/route.mjs';

interface Edge {
  a: number;
  b: number;
  len: number;
  /** Cost per metre from a to b and back. */
  ahead: number;
  back: number;
  name: string;
}
/** A place on the network: `t` metres from the edge's first node. */
export interface Stop {
  edge: number;
  t: number;
  xy: XY;
}
const SNAP = 60; // m, how far from a road a tap may land
const angle = (a: XY, b: XY) => Math.atan2(b[0] - a[0], b[1] - a[1]);
/** Too sharp to drive: about 155 degrees and more. */
const reversal = (a: number, b: number) => Math.cos(a - b) < -0.9;

/** Streets of the centre as a graph, to lay a track between tapped places. */
export class RoadGraph {
  readonly nodes: XY[] = [];
  readonly edges: Edge[] = [];
  private links: number[][] = [];

  constructor(data: District) {
    const ids = new Map<string, number>();
    const node = (p: XY) => {
      const key = p.join();
      let id = ids.get(key);
      if (id === undefined) {
        ids.set(key, (id = this.nodes.length));
        this.nodes.push(p);
        this.links.push([]);
      }
      return id;
    };
    const inside = ([x, y]: XY) =>
      x > limits.west && x < limits.east && y > limits.south && y < limits.north;
    for (const s of roadSegments(data)) {
      if (s.foot || s.track || s.tunnel || s.kind === 'service' || !inside(s.a) || !inside(s.b)) continue;
      // Wide streets race better. Nobody else drives, so one-way signs only nudge.
      const cost = s.main ? 1 : s.width < 5 ? 1.25 : 1.1;
      this.edges.push({ a: node(s.a), b: node(s.b), len: s.len, ahead: cost, back: cost * (s.oneWay ? 1.3 : 1), name: s.name });
    }
    this.edges.forEach((e, i) => {
      this.links[e.a].push(i);
      this.links[e.b].push(i);
    });
    this.keepLargest();
  }

  /** Side streets cut off by the border cannot be part of a track. */
  private keepLargest() {
    const group = this.nodes.map(() => -1);
    let best = -1,
      size = 0;
    this.nodes.forEach((_, start) => {
      if (group[start] >= 0) return;
      const queue = [start];
      group[start] = start;
      for (let i = 0; i < queue.length; i++)
        for (const k of this.links[queue[i]]) {
          const e = this.edges[k],
            n = e.a === queue[i] ? e.b : e.a;
          if (group[n] < 0) {
            group[n] = start;
            queue.push(n);
          }
        }
      if (queue.length > size) {
        size = queue.length;
        best = start;
      }
    });
    for (const e of this.edges) if (group[e.a] !== best) e.len = 0;
  }

  /** Roads under a tap, nearest first. The two sides of an avenue both count. */
  stops([x, y]: XY): (Stop & { gap: number })[] {
    const found: (Stop & { gap: number })[] = [];
    this.edges.forEach(({ a, b, len }, edge) => {
      if (len < 3) return;
      const p = this.nodes[a],
        q = this.nodes[b];
      const gap = closest(x, y, p, q);
      if (gap > SNAP) return;
      // Never exactly on a junction, so that every stop has a direction.
      const t = Math.max(1, Math.min(len - 1, ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / len));
      found.push({ edge, t, gap, xy: [p[0] + ((q[0] - p[0]) * t) / len, p[1] + ((q[1] - p[1]) * t) / len] });
    });
    found.sort((a, b) => a.gap - b.gap);
    return found.filter((s) => s.gap <= found[0].gap + 14).slice(0, 12);
  }

  /** Best way from one of the first stops to one of the last, without turning
   * back on itself. `heading` is the direction of arrival at the first. A state
   * is an edge with its direction: 2 * edge, plus 1 from b to a. */
  private leg(from: (Stop & { gap: number })[], to: (Stop & { gap: number })[], heading?: number) {
    const { nodes, edges, links } = this;
    const cost = new Float64Array(edges.length * 2).fill(Infinity);
    const via = new Int32Array(edges.length * 2).fill(-1);
    const origin = new Map<number, Stop>();
    const facing = (state: number) => {
      const { a, b } = edges[state >> 1];
      return state & 1 ? angle(nodes[b], nodes[a]) : angle(nodes[a], nodes[b]);
    };
    const rate = (state: number) => (state & 1 ? edges[state >> 1].back : edges[state >> 1].ahead);
    const target = (state: number) => (state & 1 ? edges[state >> 1].a : edges[state >> 1].b);
    /** Metres from where a direction enters the edge to a stop on it. */
    const reach = (state: number, stop: Stop) => (state & 1 ? edges[state >> 1].len - stop.t : stop.t);
    const heap: [number, number][] = [];
    const push = (item: [number, number]) => {
      let i = heap.push(item) - 1;
      while (i && heap[(i - 1) >> 1][0] > heap[i][0]) {
        const j = (i - 1) >> 1;
        [heap[i], heap[j]] = [heap[j], heap[i]];
        i = j;
      }
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let j = 2 * i + 1;
          if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
          if (j >= heap.length || heap[j][0] >= heap[i][0]) break;
          [heap[i], heap[j]] = [heap[j], heap[i]];
          i = j;
        }
      }
      return top;
    };
    let best = Infinity,
      path: XY[] = [],
      end: Stop | undefined;
    for (const s of from)
      for (const state of [2 * s.edge, 2 * s.edge + 1]) {
        if (heading !== undefined && reversal(heading, facing(state))) continue;
        const c = (edges[s.edge].len - reach(state, s)) * rate(state) + s.gap * 3;
        if (c < cost[state]) {
          cost[state] = c;
          origin.set(state, s);
          push([c, state]);
        }
        for (const q of to) {
          const d = reach(state, q) - reach(state, s);
          const direct = d * rate(state) + (s.gap + q.gap) * 3;
          if (q.edge !== s.edge || d < 1 || direct >= best) continue;
          best = direct;
          path = [s.xy, q.xy];
          end = q;
        }
      }
    while (heap.length) {
      const [c, state] = pop();
      if (c > cost[state]) continue;
      if (c >= best) break;
      const n = target(state),
        h = facing(state);
      for (const k of links[n]) {
        const next = 2 * k + (edges[k].a === n ? 0 : 1);
        if (k === state >> 1 || reversal(h, facing(next))) continue;
        for (const q of to) {
          if (q.edge !== k) continue;
          const total = c + reach(next, q) * rate(next) + q.gap * 3;
          if (total >= best) continue;
          best = total;
          path = [q.xy];
          let m = state;
          for (; ; m = via[m]) {
            path.push(nodes[target(m)]);
            if (origin.has(m)) break;
          }
          path.push(origin.get(m)!.xy);
          path.reverse();
          end = q;
        }
        const total = c + edges[k].len * rate(next);
        if (total < cost[next]) {
          cost[next] = total;
          via[next] = state;
          origin.delete(next);
          push([total, next]);
        }
      }
    }
    return end && { path, end };
  }

  /** A path along the streets through all taps. Null if one is off-road or lies
   * where the only way on is back. */
  route(taps: XY[]): { path: XY[]; stops: XY[] } | null {
    const found = taps.map((p) => this.stops(p));
    if (!found.length || found.some((f) => !f.length)) return null;
    if (found.length === 1) return { path: [], stops: [found[0][0].xy] };
    let from = found[0],
      heading: number | undefined;
    const path: XY[] = [],
      stops: XY[] = [];
    for (const to of found.slice(1)) {
      const leg = this.leg(from, to, heading);
      if (!leg) return null;
      if (!stops.length) stops.push(leg.path[0]);
      stops.push(leg.end.xy);
      for (const p of leg.path) {
        const last = path.at(-1);
        if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.5) path.push(p);
      }
      if (path.length > 1) heading = angle(path.at(-2)!, path.at(-1)!);
      from = [{ ...leg.end, gap: 0 }];
    }
    return { path: simplify(path, 0.35), stops };
  }

  /** "First street → last street", for the lobby. */
  name(path: XY[]) {
    const at = (p: XY) => {
      let name = '',
        gap = 8;
      for (const e of this.edges) {
        if (!e.name || !e.len) continue;
        const d = closest(...p, this.nodes[e.a], this.nodes[e.b]);
        if (d < gap) {
          gap = d;
          name = e.name;
        }
      }
      return name;
    };
    const middle = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const names = [at(middle(path[0], path[1])), at(middle(path.at(-2)!, path.at(-1)!))].filter(Boolean);
    return [...new Set(names)].join(' → ').slice(0, 60) || 'Özel pist';
  }
}

/** Drop points that lie within `tolerance` metres of the line without them. */
export function simplify(path: XY[], tolerance: number): XY[] {
  if (path.length < 3) return path;
  const a = path[0],
    b = path.at(-1)!;
  let far = 0,
    at = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const d = closest(...path[i], a, b);
    if (d > far) {
      far = d;
      at = i;
    }
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(path.slice(0, at + 1), tolerance), ...simplify(path.slice(at), tolerance).slice(1)];
}
