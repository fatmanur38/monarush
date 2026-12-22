import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../public/kayseri-centre.json' with { type: 'json' };
import { MX, MY, localXY, inCentre } from '../src/lib/district.ts';
import { drive, hitWall, stopped } from '../src/lib/drivePhysics.ts';
import { Obstacles } from '../src/lib/obstacles.ts';
import { RoadNetwork } from '../src/lib/roads.ts';
import { plan, replacedBlock } from '../src/lib/squareGeometry.ts';

const dt = 1 / 120;
const at = (x, y) => ({ lng: 35.5 + x / MX, lat: 38.725 + y / MY });
const road = ['primary', 'Test', 2, 1, 0, [[-50, 0], [50, 0]]];
const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];

function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) hit = !hit;
  }
  return hit;
}
function world(district) {
  const roads = new RoadNetwork(district);
  return { roads, obstacles: new Obstacles(roads, district) };
}
function step({ roads, obstacles }, s, keys = {}) {
  roads.maybeRefresh({ getStyle: () => ({ sources: {} }) }, s.lng, s.lat);
  obstacles.maybeRefresh(null, s.lng, s.lat);
  drive(s, { throttle: true, brake: false, handbrake: false, steer: 0, ...keys }, dt);
  s.lng += (s.speed * dt * Math.sin(s.heading - s.slip)) / MX;
  s.lat += (s.speed * dt * Math.cos(s.heading - s.slip)) / MY;
  const wall = obstacles.resolve(s.lng, s.lat, s.heading);
  if (!wall) return false;
  s.lng = wall.lng;
  s.lat = wall.lat;
  hitWall(s, wall.nx, wall.ny, dt);
  return true;
}

test('leaving the road applies no force to position, heading or speed', () => {
  const w = world({ streets: [road], buildings: [] });
  const s = { ...stopped(0), ...at(0, 0), speed: 20 };
  const free = { ...s };
  for (let i = 0; i < 240; i++) {
    assert.equal(step(w, s), false);
    drive(free, { throttle: true, brake: false, handbrake: false, steer: 0 }, dt);
  }
  assert.ok(localXY(s.lng, s.lat)[1] > 40);
  assert.equal(s.speed, free.speed);
  assert.equal(s.heading, 0);
});

test('a building stops the bumper at its wall and the car can reverse away', () => {
  const w = world({ streets: [road], buildings: [['yes', 0, 0, square(0, 30, 10)]] });
  const s = { ...stopped(0), ...at(0, 0), speed: 60 };
  for (let i = 0; i < 240; i++) step(w, s);
  const y = localXY(s.lng, s.lat)[1];
  assert.ok(y > 17 && y < 18, String(y));
  assert.ok(s.speed < 1);
  for (let i = 0; i < 240; i++) step(w, s, { throttle: false, brake: true });
  assert.ok(localXY(s.lng, s.lat)[1] < y - 3);
});

test('a street through a building stays open while the rest of it is solid', () => {
  const w = world({ streets: [road], buildings: [['yes', 0, 0, square(0, 0, 15)]] });
  const s = { ...stopped(Math.PI / 2), ...at(-40, 0), speed: 20 };
  for (let i = 0; i < 360; i++) assert.equal(step(w, s), false);
  assert.ok(localXY(s.lng, s.lat)[0] > 20);
  const side = { ...stopped(0), ...at(0, -40), speed: 20 };
  for (let i = 0; i < 240; i++) step(w, side);
  assert.ok(localXY(side.lng, side.lat)[1] < -15);
});

test('buildings outside the bundled centre come from the vector tiles', () => {
  const m = 1 / 111320;
  const ring = square(0, 30, 10).map(([x, y]) => [x * m, y * m]);
  const court = square(0, 30, 6).map(([x, y]) => [x * m, y * m]);
  const layers = {
    transportation: [{ properties: { class: 'minor' }, geometry: { type: 'LineString', coordinates: [[-90 * m, 0], [90 * m, 0]] } }],
    building: [
      { properties: {}, geometry: { type: 'Polygon', coordinates: [ring, court] } },
      { properties: { render_min_height: 6 }, geometry: { type: 'Polygon', coordinates: [square(40, 30, 10).map(([x, y]) => [x * m, y * m])] } },
    ],
  };
  const map = {
    getStyle: () => ({ sources: { tiles: { type: 'vector' } } }),
    querySourceFeatures: (_, { sourceLayer }) => layers[sourceLayer],
    isSourceLoaded: () => true,
  };
  const roads = new RoadNetwork();
  const obstacles = new Obstacles(roads);
  roads.maybeRefresh(map, 0, 0);
  obstacles.maybeRefresh(map, 0, 0);
  assert.ok(obstacles.resolve(0, 20.5 * m, 0).ny > 0.99);
  assert.equal(obstacles.resolve(0, 30 * m, 0), null); // courtyard
  assert.equal(obstacles.resolve(40 * m, 30 * m, 0), null); // raised storey
  assert.equal(obstacles.resolve(0, 12 * m, 0), null);
});

test('cars thrown off real Kayseri streets at any angle never end up inside a building', () => {
  const w = world(data);
  const solid = [...data.buildings.map((b) => b[3]).filter((r) => !replacedBlock(r)), plan.castle, plan.mosque];
  const boxes = solid.map((r) => [
    Math.min(...r.map((p) => p[0])), Math.max(...r.map((p) => p[0])),
    Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[1])),
  ]);
  let contacts = 0;
  const lanes = w.roads.local.filter((s) => s.len > 20);
  for (let i = 0; i < 240; i++) {
    const lane = lanes[(i * 37) % lanes.length];
    const [x, y] = lane.at(lane.len / 2);
    const s = { ...stopped(i * 2.399), ...at(x, y), speed: 20 + (i % 5) * 29 };
    if (!inCentre(s.lng, s.lat)) continue;
    for (let j = 0; j < 360 && inCentre(s.lng, s.lat); j++) {
      contacts += step(w, s, { steer: j > 180 ? (i % 3) - 1 : 0 });
      const p = localXY(s.lng, s.lat);
      boxes.forEach(([west, east, south, north], k) => {
        if (p[0] < west || p[0] > east || p[1] < south || p[1] > north || !inside(p, solid[k])) return;
        // Only the mapped street itself may lead through a footprint.
        const edge = w.roads.edge(s.lng, s.lat);
        const off = edge ? Math.hypot((edge.lng - s.lng) * MX, (edge.lat - s.lat) * MY) : 0;
        assert.ok(off < 0.05, `run ${i}, step ${j}: ${off} m off the road inside building ${k}`);
      });
    }
  }
  assert.ok(contacts > 1000);
});
