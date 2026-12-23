// Kayseri outside the surveyed centre, in 1 km cells that load around the car.
// node --experimental-strip-types scripts/city.mjs <overpass.json>...
//
// Query, per quarter of 38.62,35.32,38.83,35.65 (out body geom):
//   way[building]; way[highway]; way[railway=tram]; node[natural=tree];
//   node[railway=tram_stop]; node[highway~"^(bus_stop|crossing|traffic_signals)$"];
//   way[leisure~"^(park|garden)$"]; way[landuse~"^(grass|forest)$"]; way[natural=wood];
//
// Many streets are mapped without their houses. Dense residential streets get
// plausible ones here, once, so that every player meets the same walls.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { areaOf, CELL, cellOf, closest, inCentreXY, roadSegments } from '../src/lib/district.ts';
import { randomSequence } from '../src/lib/random.ts';
import { parse } from './osm.mjs';

const seen = new Set(), features = [];
let date = '';
for (const file of process.argv.slice(2)) {
  const source = JSON.parse(readFileSync(file, 'utf8'));
  if (source.remark) throw new Error(file + ': ' + source.remark);
  date = source.osm3s.timestamp_osm_base;
  for (const e of source.elements) {
    if (seen.has(e.type + e.id)) continue;
    seen.add(e.type + e.id);
    features.push(e);
  }
}
const city = parse(features);
const cells = new Map();
function cell([x, y]) {
  const key = cellOf(x, y);
  let c = cells.get(key);
  if (!c) cells.set(key, (c = { buildings: [], streets: [], stops: [], parks: [], trees: [], places: [], invented: 0 }));
  return c;
}

/** Items by the 40 m squares that their bounding box touches. */
class Grid {
  squares = new Map();
  *keys(ring, margin = 0) {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - margin) / 40); i <= (Math.max(...xs) + margin) / 40; i++)
      for (let j = Math.floor((Math.min(...ys) - margin) / 40); j <= (Math.max(...ys) + margin) / 40; j++) yield i + ',' + j;
  }
  add(ring, item) {
    for (const k of this.keys(ring)) (this.squares.get(k) ?? this.squares.set(k, []).get(k)).push(item);
  }
  near(ring, margin) {
    const found = new Set();
    for (const k of this.keys(ring, margin)) for (const item of this.squares.get(k) ?? []) found.add(item);
    return found;
  }
}
function contains(ring, [x, y]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j], [c, d] = ring[i];
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) hit = !hit;
  }
  return hit;
}
const gap = (p, ring) => Math.min(...ring.map((a, i) => closest(...p, a, ring[(i + 1) % ring.length])));

const taken = new Grid();
let mapped = 0;
for (const b of city.buildings) {
  if (Math.abs(areaOf(b[3])) < 3) continue;
  taken.add(b[3], b[3]);
  if (inCentreXY(...b[3][0])) continue;
  cell(b[3][0]).buildings.push(b);
  mapped++;
}
for (const ring of city.parks) {
  taken.add(ring, ring);
  if (!inCentreXY(...ring[0])) cell(ring[0]).parks.push(ring);
}
for (const p of city.trees) if (!inCentreXY(...p)) cell(p).trees.push(p);
for (const s of city.stops) if (!inCentreXY(...s[2])) cell(s[2]).stops.push(s);

// Cut streets at the cell borders, between two of their points.
for (const street of city.streets) {
  const line = street[5];
  let run = [], home;
  for (let i = 1; i < line.length; i++) {
    const mid = [(line[i - 1][0] + line[i][0]) / 2, (line[i - 1][1] + line[i][1]) / 2];
    const next = inCentreXY(...mid) ? undefined : cell(mid);
    if (next !== home) {
      home = next;
      run = [line[i - 1]];
      if (home) home.streets.push([...street.slice(0, 5), run]);
    }
    run.push(line[i]);
  }
}

const segments = roadSegments(city);
const roads = new Grid();
for (const s of segments) if (!s.tunnel) roads.add([s.a, s.b], s);
let added = 0;
for (const s of segments) {
  if (s.kind !== 'residential' && s.kind !== 'living_street') continue;
  const mid = s.at(s.len / 2);
  // Country lanes stay open. Neighbourhoods have a street every few plots.
  let around = 0;
  for (const r of roads.near([mid], 80)) if (r.kind === 'residential' && r !== s) around += Math.min(r.len, 120);
  if (around < 420) continue;
  const random = randomSequence(Math.abs(Math.imul(Math.round(mid[0] * 10), 73856093) ^ Math.imul(Math.round(mid[1] * 10), 19349663)));
  const downtown = Math.hypot(mid[0], mid[1]) < 7500 && around > 650;
  for (const side of [-1, 1]) {
    for (let t = 5; ; ) {
      const wide = downtown ? 15 + random() * 6 : 9 + random() * 4, deep = downtown ? 12 + random() * 3 : 8 + random() * 3;
      if (t + wide > s.len - 4) break;
      const front = side * (s.half + 4.6 + random() * 1.6), back = front + side * deep;
      const round = ([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      const lot = [s.at(t, front), s.at(t + wide, front), s.at(t + wide, back), s.at(t, back)].map(round);
      const floors = downtown ? 4 + Math.floor(random() * 3) : 1 + Math.floor(random() * 2.4);
      t += wide + 5 + random() * 7;
      if (inCentreXY(...lot[0]) || inCentreXY(...lot[2])) continue;
      const probes = [];
      for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) probes.push([
        lot[0][0] + (lot[1][0] - lot[0][0]) * u + (lot[3][0] - lot[0][0]) * v,
        lot[0][1] + (lot[1][1] - lot[0][1]) * u + (lot[3][1] - lot[0][1]) * v,
      ]);
      if ([...taken.near(lot, 6)].some((r) => probes.some((p) => contains(r, p) || gap(p, r) < 4) || r.some((p) => contains(lot, p)))) continue;
      if ([...roads.near(lot, 14)].some((r) => probes.some((p) => closest(...p, r.a, r.b) < r.half + (r.main ? 7.6 : 4)))) continue;
      const c = cell(lot[0]);
      c.buildings.push([downtown ? 'apartments' : 'house', 0, floors, lot]);
      c.invented++;
      taken.add(lot, lot);
      added++;
    }
  }
}

rmSync('public/kayseri', { recursive: true, force: true });
mkdirSync('public/kayseri', { recursive: true });
let bytes = 0, largest = 0;
const index = [];
for (const [key, c] of cells) {
  if (!c.streets.length && !c.buildings.length) continue;
  const text = JSON.stringify(c);
  bytes += text.length;
  largest = Math.max(largest, text.length);
  index.push(key);
  writeFileSync(`public/kayseri/${key}.json`, text);
}
writeFileSync('public/kayseri/index.json', JSON.stringify({
  attribution: '© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright',
  note: 'The last `invented` buildings of each cell are made up by scripts/city.mjs, not surveyed.',
  date, size: CELL, cells: index.sort(),
}));
console.log({ mapped, added, cells: index.length, megabytes: +(bytes / 1e6).toFixed(1), largest });
