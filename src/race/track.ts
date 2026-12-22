import data from '../../server/track.json' with { type: 'json' };

import { point, frame, grid } from '../../server/route.mjs';
export { point, grid };
export const { trackId, origin } = data;
const mx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
export const lengthMeters = data.gates.at(-1)!;
export const halfWidth = 5;

export const gates = data.gates.map((d) => point(d));
export const boxes = data.boxes.map((d) => point(d));
export const slots = data.gates.slice(1, -1).flatMap((d, i) =>
  data.offsets.map((offset, area) => ({
    ...point(d, offset),
    gateId: i + 2,
    area,
    slotId: 3 * (i + 1) + area,
    label: i + 2 + ' · ' + (offset > 0 ? 'Sol' : offset < 0 ? 'Sağ' : 'Orta'),
  })),
);
export type Pos = ReturnType<typeof point>;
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
