import data from './sivas.json' with { type: 'json' };
import { MX, MY, localXY } from '../lib/district.ts';

export const { trackId } = data;
// District coordinates are metres east and north of the Kayseri origin.
export function point(distance: number, offset = 0) {
  const path = data.centreline;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      dx = path[i][0] - x,
      dy = path[i][1] - y;
    const length = Math.hypot(dx, dy);
    if (distance <= length)
      return {
        x: x + (distance * dx + offset * dy) / length,
        y: y + (distance * dy - offset * dx) / length,
        heading: Math.atan2(dx, dy),
      };
    distance -= length;
  }
  throw Error('Pist dışı');
}
export const gates = data.gates.map((d) => point(d));
export const boxes = data.boxes.map((d) => point(d, 1));
export const slots = data.gates
  .slice(1, -1)
  .flatMap((d, i) =>
    [-2, 0, 2].map((offset, j) => ({
      ...point(d, offset),
      slotId: i + 1 + '.' + j,
    })),
  );
export type Pos = ReturnType<typeof point>;
export function pose(p: Pos) {
  return { lng: 35.5 + p.x / MX, lat: 38.725 + p.y / MY, heading: p.heading };
}
export function relative(s: { lng: number; lat: number }, p: Pos) {
  const [x, y] = localXY(s.lng, s.lat),
    dx = x - p.x,
    dy = y - p.y;
  const a = Math.sin(p.heading),
    b = Math.cos(p.heading);
  return { along: dx * a + dy * b, side: dx * b - dy * a };
}
export function crosses(
  a: ReturnType<typeof relative>,
  b: ReturnType<typeof relative>,
  width = 3.7,
) {
  if (a.along >= 0 || b.along < 0) return false;
  return (
    Math.abs(a.side + ((b.side - a.side) * -a.along) / (b.along - a.along)) <=
    width
  );
}
