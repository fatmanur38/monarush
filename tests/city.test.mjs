import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import centre from '../public/kayseri-centre.json' with { type: 'json' };
import index from '../public/kayseri/index.json' with { type: 'json' };
import { boulevard } from '../src/lib/boulevard.ts';
import { cityCells } from '../src/lib/cityCells.ts';
import { CELL, cellOf, closest, inCentreXY, localXY, MX, MY, roadSegments } from '../src/lib/district.ts';
import { drive, hitWall, stopped } from '../src/lib/drivePhysics.ts';
import { Obstacles } from '../src/lib/obstacles.ts';
import { RoadNetwork } from '../src/lib/roads.ts';
import { StreetMesh } from '../src/lib/streetMesh.ts';

const load = (key) => JSON.parse(readFileSync(new URL(`../public/kayseri/${key}.json`, import.meta.url), 'utf8'));
const at = (x, y) => ({ lng: 35.5 + x / MX, lat: 38.725 + y / MY });
const part = (data) => ({ data, segments: roadSegments(data) });
const inside = ([x, y], ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) hit = !hit;
  }
  return hit;
};

test('every listed cell exists and leaves the surveyed centre alone', () => {
  assert.match(index.attribution, /OpenStreetMap.*ODbL/);
  assert.equal(index.size, CELL);
  assert.deepEqual(readdirSync(new URL('../public/kayseri', import.meta.url)).filter((f) => f !== 'index.json').sort(),
    index.cells.map((k) => k + '.json').sort());
  let homes = 0;
  for (const key of index.cells) {
    const { buildings } = load(key);
    homes += buildings.length;
    for (const [, , , ring] of buildings) {
      assert.equal(cellOf(...ring[0]), key);
      assert.equal(inCentreXY(...ring[0]), false);
    }
  }
  assert.ok(homes > 80_000);
});

test('invented homes keep off the asphalt of their neighbourhood', () => {
  let checked = 0;
  for (const key of index.cells.filter((_, i) => i % 12 === 0)) {
    const { buildings, streets, invented } = load(key);
    const roads = roadSegments({ streets }).filter((s) => !s.tunnel);
    for (const [, , , ring] of invented ? buildings.slice(-invented) : []) {
      for (const p of ring)
        for (const s of roads) assert.ok(closest(...p, s.a, s.b) > s.half + 3.8, `${key}: home at ${p} on ${s.name || s.kind}`);
      checked++;
    }
  }
  assert.ok(checked > 1000, String(checked));
});

const busiest = ['-3_-4', '-2_-4', '5_-3', '1_0'];
test('side streets get cars and trees, and all of them stay off the asphalt', () => {
  let count = 0;
  for (const key of busiest) {
    const data = load(key);
    const segments = roadSegments(data);
    const lanes = segments.filter((s) => s.kind === 'residential' && s.len > 60);
    for (let i = 0; i < 12; i++) {
      const s = lanes[(i * 17) % lanes.length];
      const [x, y] = s.at(s.len / 2);
      const props = new StreetMesh();
      const roads = segments.filter((r) => closest(x, y, r.a, r.b) < 310);
      for (const _ of boulevard({ ...data, places: [] }, roads, [x, y], new StreetMesh(), props));
      count += props.solids.length;
      for (let t = 2; t < s.len - 2; t += 1)
        for (const d of [-s.half + 0.3, 0, s.half - 0.3])
          assert.ok(!props.solids.some((ring) => inside(s.at(t, d), ring)), `${key} ${s.name} ${t}/${d}`);
    }
  }
  assert.ok(count > 500, String(count));
});

test('homes outside the centre are solid once their cell is loaded', () => {
  const roads = new RoadNetwork(centre);
  const obstacles = new Obstacles(roads, centre);
  cityCells.replace(busiest.map((k) => part(load(k))));
  const rings = busiest.flatMap((k) => load(k).buildings.map((b) => b[3]));
  let stops = 0;
  for (let i = 0; i < 160; i++) {
    const segments = cityCells.parts[i % busiest.length].segments.filter((s) => s.kind === 'residential' && s.len > 50);
    const lane = segments[(i * 13) % segments.length];
    const s = { ...stopped(i * 0.7), ...at(...lane.at(lane.len / 2)), speed: 25 };
    for (let j = 0; j < 240; j++) {
      roads.maybeRefresh({ getStyle: () => ({ sources: {} }) }, s.lng, s.lat);
      obstacles.maybeRefresh(null, s.lng, s.lat);
      drive(s, { throttle: true, brake: false, handbrake: false, steer: 0 }, 1 / 120);
      const wall = obstacles.advance(s, (s.speed * Math.sin(s.heading - s.slip)) / 120 / MX, (s.speed * Math.cos(s.heading - s.slip)) / 120 / MY);
      if (wall) {
        hitWall(s, wall.nx, wall.ny, 1 / 120);
        stops++;
      }
      const p = localXY(s.lng, s.lat);
      if (!rings.some((r) => Math.abs(r[0][0] - p[0]) < 90 && Math.abs(r[0][1] - p[1]) < 90 && inside(p, r))) continue;
      const edge = roads.edge(s.lng, s.lat);
      const off = edge ? Math.hypot((edge.lng - s.lng) * MX, (edge.lat - s.lat) * MY) : 0;
      assert.ok(off < 0.05, `run ${i}: ${off} m off the road inside a building`);
    }
  }
  assert.ok(stops > 500, String(stops));
  cityCells.replace([]);
});
