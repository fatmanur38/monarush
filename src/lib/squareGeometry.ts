import type { XY } from './district';
import type { StreetMesh } from './streetMesh';
import survey from './meydan.json' with { type: 'json' };

export const plan = survey as unknown as {
  castle: XY[];
  galleries: XY[][];
  madrasa: XY[];
  courtyard: XY[];
  platforms: XY[][];
  monument: XY;
  sycamore: XY;
  lawn: XY[];
  mosque: XY[];
  formerCafes: XY[][];
};
export const inSquare = ([x, y]: XY) => x > -1153 && x < -977 && y > -384 && y < -235;

// The lawn perimeter is tagged as a building in addition to the individual
// government buildings inside it. Keep the latter and the real open space.
const replaced = [plan.mosque, plan.lawn, ...plan.formerCafes];
export function replacedBlock(ring: XY[]) {
  return replaced.some(
    (r) => r.length === ring.length && Math.hypot(r[0][0] - ring[0][0], r[0][1] - ring[0][1]) < 0.3,
  );
}

export function edge(a: XY, b: XY) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = Math.hypot(dx, dy);
  const at = (t: number, d = 0): XY => [a[0] + (t * dx - d * dy) / len, a[1] + (t * dy + d * dx) / len];
  return { len, at };
}
export const circle = ([x, y]: XY, r: number, n = 32): XY[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
export function banner(m: StreetMesh, p: XY, h: number, w: number) {
  m.pole(p, 0, h, 0.096, 0.043, '#bdbabd');
  m.pole(p, h, 0.15, 0.106, 0.02, '#e0ad57');
  m.wall(p, [p[0] - w, p[1] + w * 0.22], h - (w * 2) / 3 - 0.12, h - 0.12, '#fff', 1, 'flag');
}
