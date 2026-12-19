import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoadNetwork } from '../src/lib/roads.ts';
import district from '../public/kayseri-centre.json' with { type: 'json' };
import {
  gates,
  boxes,
  slots,
  pose,
  point,
  crosses,
} from '../src/race/track.ts';
test('Sivas centreline, gates, boxes and slots stay inside road boundaries', () => {
  const roads = new RoadNetwork(district);
  for (const p of [
    ...Array.from({ length: 651 }, (_, i) => point(i)),
    ...gates,
    ...slots,
    ...boxes,
  ]) {
    const { lng, lat } = pose(p);
    roads.maybeRefresh(null, lng, lat);
    assert.ok(!roads.edge(lng, lat));
  }
});
test('gate requires a forward crossing inside its posts', () => {
  const a = { along: -5, side: 1 },
    b = { along: 6, side: 2 };
  assert.ok(crosses(a, b));
  assert.ok(!crosses(b, a));
  assert.ok(!crosses(a, a));
  assert.ok(!crosses({ ...a, side: 7 }, b));
});

import { drive, stopped, slideAlongEdge } from '../src/lib/drivePhysics.ts';
import { relative } from '../src/race/track.ts';
test('a real throttle run clears the six gates and finish in order', () => {
  const roads = new RoadNetwork(district);
  const s = { ...stopped(), ...pose(gates[0]) };
  let next = 1;
  const dt = 1 / 120;
  for (let tick = 0; tick < 3600 && next < gates.length; tick++) {
    const before = relative(s, gates[next]);
    roads.maybeRefresh(null, s.lng, s.lat);
    drive(s, { throttle: true, brake: false, steer: 0, handbrake: false }, dt);
    s.lng +=
      (s.speed * dt * Math.sin(s.heading - s.slip)) /
      (111320 * Math.cos((s.lat * Math.PI) / 180));
    s.lat += (s.speed * dt * Math.cos(s.heading - s.slip)) / 111320;
    const edge = roads.edge(s.lng, s.lat);
    if (edge) {
      s.lng = edge.lng;
      s.lat = edge.lat;
      slideAlongEdge(s, edge.nx, edge.ny, dt);
    }
    if (crosses(before, relative(s, gates[next]))) next++;
  }
  assert.equal(next, gates.length);
});
