import data from '../../server/track.json' with { type: 'json' };
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import { cleanName, cleanPath, frame, grid, layCourse, point } from '../../server/route.mjs';
export { point, grid };
export const { trackId, origin } = data;
const mx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
export const lengthMeters = data.gates.at(-1)!;
export const halfWidth = 5;
export type Pos = ReturnType<typeof point>;

export const hash = (value: unknown) =>
  '0x' + bytesToHex(sha256(JSON.stringify(value)));

/** What the host sends and the lobby repeats. */
export interface CustomTrack {
  path: [number, number][];
  name: string;
}
function build(id: string, trackHash: string, name: string, path?: [number, number][]) {
  const laid = layCourse(path);
  const { at, marks, boxMarks, rows } = laid;
  return {
    ...laid,
    trackId: id,
    trackHash,
    name,
    gates: marks.map((d) => at(d)),
    boxes: boxMarks.map((d) => at(d)),
    slots: rows.flatMap((gate, row) =>
      data.offsets.map((offset, area) => ({
        ...at(marks[gate], offset),
        gateId: gate + 1,
        area,
        slotId: 3 * (row + 1) + area,
        label: gate + 1 + ' · ' + (offset > 0 ? 'Sol' : offset < 0 ? 'Sağ' : 'Orta'),
      })),
    ),
    length: marks.at(-1)! - marks[0],
  };
}
export type Course = ReturnType<typeof build>;
export const standard = build(trackId, hash(data), 'İstasyon → Meydan → Forum yönü');
export const { gates, boxes, slots } = standard;

/** A drawn track, or undefined if it breaks a rule in server/route.mjs. */
export function customCourse(track?: Partial<CustomTrack> | null): Course | undefined {
  const path = cleanPath(track?.path);
  return path ? build('custom', hash({ trackId: 'custom', path }), cleanName(track!.name), path) : undefined;
}

export function pose(p: Pos) {
  return {
    lng: origin[0] + p.x / mx,
    lat: origin[1] + p.y / 111320,
    heading: p.heading,
  };
}
export function localPosition(s: {
  lng: number;
  lat: number;
  heading: number;
}) {
  return {
    x: (s.lng - origin[0]) * mx,
    y: (s.lat - origin[1]) * 111320,
    heading: s.heading,
  };
}
export function relative(s: { lng: number; lat: number }, p: Pos) {
  return frame(localPosition({ ...s, heading: 0 }), p);
}
export function crosses(
  a: ReturnType<typeof relative>,
  b: ReturnType<typeof relative>,
  width = halfWidth,
) {
  if (a.along >= 0 || b.along < 0) return false;
  return (
    Math.abs(a.side + ((b.side - a.side) * -a.along) / (b.along - a.along)) <=
    width
  );
}

/** Where to head for the next gate: a point a little further along the road,
 * so the arrow follows bends, and the distance left by road. */
export function guide({ at, marks }: Course, s: { lng: number; lat: number }, next: number) {
  const { x, y } = localPosition({ ...s, heading: 0 });
  const end = marks[Math.min(next, marks.length - 1)];
  let near = end,
    gap = Infinity;
  for (let d = marks[Math.max(0, next - 1)] - 24; d <= end; d += 3) {
    const p = at(d);
    const g = Math.hypot(p.x - x, p.y - y);
    if (g < gap) {
      gap = g;
      near = d;
    }
  }
  const target = at(Math.min(end, near + (gap > 25 ? 0 : 30)));
  return { angle: Math.atan2(target.x - x, target.y - y), distance: end - near + (gap > 12 ? gap : 0) };
}
