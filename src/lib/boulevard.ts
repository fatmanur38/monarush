import { inSquare } from './squareGeometry.ts';
import { SHOP_TYPES } from './streetMaterials.ts';
import { parkedCar } from './parked.ts';
import { closest, type District, type Segment, type XY } from './district.ts';
import { StreetMesh } from './streetMesh.ts';
import { randomSequence } from './random.ts';

export function tree(mesh: StreetMesh, p: XY, seed: number, scale = 1) {
  const random = randomSequence(seed);
  const h = (3.4 + random() * 2.5) * scale,
    r = (1.15 + random() * 0.95) * scale;
  const greens = ['#aac38a', '#8bb488', '#b9ce8c', '#85b997', '#c0ce93'];
  mesh.pole(p, 0, h * 0.86, 0.116 * scale, 0.05 * scale, '#735b4b');
  mesh.crown(p, h, r * 0.56, r * 0.76, '#425e2d');
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4,
      k = Math.sqrt(random()) * r;
    const x = p[0] + k * Math.cos(a),
      y = p[1] + k * Math.sin(a),
      z = h + (random() - 0.45) * r * 1.45;
    const w = r * (0.69 + random() * 0.48);
    const color = greens[Math.floor(random() * greens.length)];
    const dx = Math.cos(i * 1.1) * w,
      dy = Math.sin(i * 1.1) * w;
    mesh.quad(
      [x - dx, y - dy, z - w],
      [x + dx, y + dy, z - w],
      [x + dx, y + dy, z + w],
      [x - dx, y - dy, z + w],
      color,
      (z > h ? 1.1 : 0.7) + random() * 0.25,
      'leaves',
    );
    if (i < 5) {
      const b = h * 0.56;
      mesh.quad([p[0] - 0.052, p[1], b], [p[0] + 0.052, p[1], b], [x + 0.03, y, z], [x - 0.03, y, z], '#6a543c');
    }
  }
  const ring: XY[] = [];
  for (let i = 0; i < 12; i++)
    ring.push([p[0] + h * 0.48 + Math.cos(i * 0.524) * r * 1.25, p[1] + h * 0.35 + Math.sin(i * 0.524) * r]);
  mesh.polygon(ring, 0.043, '#192335', 'shade');
}

function inRing(ring: XY[], [x, y]: XY) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [u, v] = ring[i],
      [a, b] = ring[j];
    if (v > y !== b > y && x < u + ((a - u) * (y - v)) / (b - v)) hit = !hit;
  }
  return hit;
}

function lamp(mesh: StreetMesh, s: Segment, t: number, d: number) {
  const p = s.at(t, d),
    head = s.at(t, d - Math.sign(d) * 1.37);
  mesh.pole(p, 0, 0.64, 0.19, 0.13, '#3e4447');
  mesh.pole(p, 0.6, 7.26, 0.105, 0.053, '#8c9599');
  mesh.box(p, head, 0.08, 7.79, 0.08, '#899498');
  mesh.box(head, s.at(t, d - Math.sign(d) * 2.19), 0.33, 7.7, 0.18, '#414954');
  mesh.box(head, s.at(t, d - Math.sign(d) * 2.13), 0.29, 7.68, 0.05, '#fff5d5');
  mesh.strip(p, [p[0] + 3.8, p[1] + 2.8], 0.13, 0.044, '#192335', 0, 'shade');
}

function tram(ground: StreetMesh, props: StreetMesh, s: Segment, lo: number, hi: number) {
  const { at, start } = s;
  const a = at(lo),
    b = at(hi);
  const crossing = at((lo + hi) / 2);
  const onRoad = crossing[0] > -979 && crossing[0] < -921 && crossing[1] > -332 && crossing[1] < -296;
  if (!onRoad) ground.strip(a, b, 4.96, -0.027, '#e3f1ba', 0, 'grass');
  for (const d of [-0.718, 0.718]) {
    ground.strip(a, b, 0.2, -0.016, '#463b35', d);
    ground.strip(a, b, 0.085, -0.008, '#b5b3ab', d);
  }
  if (onRoad || inSquare(at((lo + hi) / 2))) {
    props.wall(a, b, 5.7, 5.73, '#343533');
    return;
  }
  // Opposite tracks have opposite bearings. Put fencing on the road side.
  const l = at(lo, -2.08),
    r = at(hi, -2.08);
  ground.box(l, r, 0.24, -0.02, 0.16, '#d7d5c9');
  props.box(l, r, 0.043, 0.87, 0.052, '#636c67');
  props.box(l, r, 0.033, 0.33, 0.033, '#636c67');
  for (let t = Math.ceil((lo + start) / 2.5) * 2.5 - start; t < hi; t += 2.5)
    props.pole(at(t, -2.08), 0.11, 0.83, 0.04, 0.04, '#555e5c', 4);
  props.strip(a, b, 0.026, 5.71, '#343533');
  props.wall(a, b, 5.7, 5.728, '#343533');
  for (let t = Math.ceil((lo + start) / 32) * 32 - start; t < hi; t += 32) {
    props.pole(at(t, 1.8), 0, 7.28, 0.102, 0.069, '#60676a');
    props.box(at(t, 1.8), at(t, -0.35), 0.07, 5.74, 0.07, '#657072');
  }
}

export function* boulevard(data: District, roads: Segment[], center: XY, ground: StreetMesh, props: StreetMesh) {
  const [x, y] = center;
  const near = (p: XY, d: number) => Math.hypot(p[0] - x, p[1] - y) < d;
  const placed: XY[] = [];
  const buildings = data.buildings.filter((b) => near(b[3][0], 215));
  const plaza = inSquare;
  const insideBlock = (p: XY) => buildings.some(([, , , ring]) => inRing(ring, p));
  const free = (p: XY, margin: number, except?: Segment) =>
    !roads.some((r) => r !== except && !r.foot && !r.tunnel && closest(...p, r.a, r.b) < r.half + margin);
  function plant(p: XY) {
    if (!near(p, 148) || placed.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.85) || !free(p, 0.4)) return;
    placed.push(p);
    tree(props, p, Math.round(1234 * p[0] + 179 * p[1]));
  }
  /** Kerbside cars, trees and lamps where people live. Everything stands off
   * the asphalt, so a race through here has the whole road. */
  function sideStreet(s: Segment, along: number) {
    const { at, len, start, half } = s;
    const clear = (t: number) => t > 6 && t < len - 6;
    const from = Math.max(0, along - 110),
      to = Math.min(len, along + 110);
    for (let t = Math.ceil((from + start) / 6.6) * 6.6 - start; t < to; t += 6.6) {
      const seed = Math.abs(Math.imul(Math.round((t + start) * 10), 262417) ^ Math.imul(Math.round(s.a[0] * 10), 1723));
      const d = (seed % 2 ? 1 : -1) * (half + 1.22);
      const p = at(t, d);
      if (
        seed % 7 > 2 ||
        !clear(t) ||
        plaza(p) ||
        !near(p, 92) ||
        !free(p, 2.4, s) ||
        placed.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 5) ||
        [-2.3, 0, 2.3].some((u) => insideBlock(at(t + u, d + Math.sign(d))))
      )
        continue;
      parkedCar(props, s, t, d, seed >> 3);
      placed.push(p);
    }
    for (let t = Math.ceil((from + start) / 13) * 13 - start; t < to; t += 13) {
      const n = Math.round((t + start) / 13);
      const d = (n % 2 ? 1 : -1) * (half + 1.25);
      const p = at(t, d);
      if (t < 4 || t > len - 4 || plaza(p) || !near(p, 120) || !free(p, 0.5, s) || insideBlock(p)) continue;
      if (placed.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.4)) continue;
      if (n % 4) plant(p);
      else lamp(props, s, t, d);
    }
  }
  for (const ring of data.parks)
    if (ring.some((p) => near(p, 280))) ground.polygon(ring, -0.21, '#ffffff', 'grass');
  for (const p of data.trees) if (!plaza(p)) plant(p);
  // Few park trees are mapped one by one. Scatter the rest on a loose grid.
  for (const ring of data.parks) {
    const xs = ring.map((p) => p[0]),
      ys = ring.map((p) => p[1]);
    const from = (values: number[], c: number) => Math.ceil(Math.max(Math.min(...values), c - 100) / 11);
    const to = (values: number[], c: number) => Math.min(Math.max(...values), c + 100) / 11;
    for (let i = from(xs, x); i <= to(xs, x); i++)
      for (let j = from(ys, y); j <= to(ys, y); j++) {
        const seed = Math.abs(Math.imul(i, 73856093) ^ Math.imul(j, 19349663));
        if (seed % 5 < 2) continue;
        const p: XY = [i * 11 + (seed % 61) / 10 - 3, j * 11 + (seed % 53) / 10 - 2.6];
        if (!plaza(p) && near(p, 100) && inRing(ring, p) && !insideBlock(p)) plant(p);
      }
    yield;
  }
  for (const s of roads) {
    yield;
    const { a, b, at, len, start, half, width, main, foot, track, count, tunnel } = s;
    const ux = (b[0] - a[0]) / len,
      uy = (b[1] - a[1]) / len;
    const along = (x - a[0]) * ux + (y - a[1]) * uy;
    const lo = Math.max(0, along - 300),
      hi = Math.min(len, along + 300);
    if (track) {
      if (!tunnel) {
        tram(ground, props, s, lo, hi);
        // The green tram median also carries a row of small trees.
        for (
          let t = Math.ceil((Math.max(lo, along - 140) + start) / 18) * 18 - start;
          t < Math.min(hi, along + 140);
          t += 18
        ) {
          const pos = at(t, -3.34);
          if (
            !plaza(pos) &&
            t > 6 &&
            t < len - 6 &&
            free(pos, 0.7, s) &&
            !data.stops.some(
              (stop) => stop[0] === 'tram_stop' && Math.hypot(stop[2][0] - pos[0], stop[2][1] - pos[1]) < 17,
            )
          )
            plant(pos);
        }
      }
      continue;
    }
    const sidewalk = main ? 7.4 : s.kind === 'tertiary' ? 4.8 : 2.2;
    const p = at(lo - 0.22),
      q = at(hi + 0.22);
    if (!tunnel) ground.strip(p, q, width + 2 * sidewalk, foot ? -0.125 : -0.16, '#fff', 0, 'pavement');
    if (foot) continue;
    const z = tunnel ? -0.095 : main ? -0.056 : -0.066;
    ground.strip(at(lo - 0.56), at(hi + 0.56), width + 0.38, z - 0.013, '#e4e1d9');
    ground.strip(p, q, width, z, '#ffffff', 0, 'asphalt');
    if (tunnel) {
      for (const d of [-1, 1]) ground.strip(p, q, 0.12, z + 0.009, '#f3dc98', d * (half - 0.19));
      continue;
    }
    for (const side of [-1, 1]) {
      const d = side * half;
      ground.strip(p, q, 0.18, z + 0.004, '#424549', d - side * 0.09);
      if (main) ground.strip(p, q, 0.106, z + 0.009, '#e9e5d7', d - side * 0.285);
    }
    if (!main && s.kind !== 'tertiary') {
      if (s.kind !== 'service') sideStreet(s, along);
      continue;
    }
    for (let i = 1; i < count; i++) {
      const d = (i * width) / count - half;
      for (let t = Math.ceil((lo + start) / 8) * 8 - start; t + 0.3 < hi; t += 8) {
        ground.strip(at(t), at(Math.min(hi, t + 3)), 0.145, z + 0.012, '#eeeae0', d);
      }
    }
    const left = Math.max(lo, along - 150),
      right = Math.min(hi, along + 150);
    if (s.oneWay && len > 54 && s.name && count > 1) {
      // Direction arrows sit between the lane dividers on long approaches.
      for (let t = Math.ceil((left + start) / 92) * 92 - start; t < right; t += 92) {
        if (t < 7 || t > len - 7) continue;
        for (let i = 0; i < count; i++) {
          const d = ((i + 0.5) * width) / count - half;
          ground.strip(at(t - 1.8, d), at(t + 0.55, d), 0.16, z + 0.013, '#ebe9df');
          for (const side of [-1, 1])
            ground.strip(at(t + 0.12, d + side * 0.5), at(t + 1.36, d), 0.17, z + 0.013, '#ebe9df');
        }
      }
    }
    const parking = main && len > 31 && s.kind !== 'trunk' && !!s.name;
    if (parking) {
      // Park on the outer kerb, leaving junctions, buildings, rails and
      // driveways free. Never introduce obstacles into the physics corridor.
      const d = -half - 1.44;
      for (let t = Math.ceil((left + start) / 6.4) * 6.4 - start; t < right; t += 6.4) {
        if (t < 7 || t > len - 7) continue;
        const p = at(t, d);
        const seed = Math.abs(Math.imul(Math.round(p[0] * 10), 262417) ^ Math.imul(Math.round(p[1] * 10), 1723));
        if (
          plaza(p) ||
          seed % 3 === 0 ||
          !near(p, 126) ||
          !free(p, 2.65, s) ||
          placed.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.1) ||
          [t - 2.3, t, t + 2.3].some((u) => insideBlock(at(u, d - 1.25)))
        )
          continue;
        parkedCar(props, s, t, d, seed);
        placed.push(p);
        ground.strip(at(t - 3.02, d), at(t + 3.02, d), 2.37, -0.106, '#d1d2d2', 0, 'asphalt');
      }
    }
    for (let t = Math.ceil((left + start) / 12) * 12 - start; t < right; t += 12) {
      if (t < 3 || t > len - 3) continue;
      const offset = -(half + (parking ? 3.82 : 1.1));
      const pos = at(t, offset);
      if (plaza(pos) || !near(pos, 149) || !free(pos, 0.42, s) || insideBlock(pos)) continue;
      if (Math.round((t + start) / 12) % 3 === 0) lamp(props, s, t, offset);
      else plant(pos);
    }
  }
  for (const [kind, name, p] of data.stops) {
    if (kind === 'tram_stop' && plaza(p)) continue;
    if (kind === 'tram_stop' && near(p, 180)) {
      const track = roads.find((r) => r.track && !r.tunnel && closest(...p, r.a, r.b) < 0.9);
      if (!track) continue;
      const { a, b, len, at } = track;
      const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len;
      const platform = (u: number, d = 0) => at(t + u, -2.65 + d);
      props.box(platform(-14), platform(14), 1.98, 0, 0.32, '#ded9cc');
      props.strip(platform(-14, 0.89), platform(14, 0.89), 0.14, 0.325, '#ffc83b');
      for (const n of [-6, 0, 6]) props.pole(platform(n, -0.63), 0.3, 2.8, 0.09, 0.09, '#383f46');
      props.box(platform(-7), platform(7), 2.1, 3, 0.2, '#526877');
      props.box(platform(-7), platform(7), 2.14, 3.14, 0.08, '#dc3830');
      props.box(platform(-2), platform(2), 0.55, 0.59, 0.2, '#92735c');
      const id =
        SHOP_TYPES.length +
        data.places.length +
        data.stops.filter(([kind]) => kind === 'tram_stop').findIndex((stop) => stop[1] === name);
      props.sign(platform(-2.7, -0.8), platform(2.7, -0.8), 2.24, 2.92, id);
      props.sign(platform(2.7, 0.8), platform(-2.7, 0.8), 2.24, 2.92, id);
      continue;
    }
    if (!near(p, 140)) continue;
    let best = Infinity,
      road: Segment | undefined;
    for (const s of roads) {
      if (s.foot || s.track || s.tunnel) continue;
      const d = closest(...p, s.a, s.b);
      if (d < best) {
        best = d;
        road = s;
      }
    }
    if (!road || best > 14) continue;
    const { a, b, len, at, half } = road;
    const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len;
    if (kind === 'crossing' || kind === 'traffic_signals') {
      for (let i = -half + 0.45; i < half - 0.15; i += 0.85)
        ground.strip(at(t - 1.6, i), at(t + 1.6, i), 0.43, -0.03, '#faf5e8');
      if (kind === 'traffic_signals') {
        const d = -half - 0.48;
        props.pole(at(t, d), 0, 3.6, 0.081, 0.07, '#484c4f');
        props.box(at(t - 0.15, d), at(t + 0.11, d), 0.4, 2.9, 1.08, '#232524');
        for (let i = 0; i < 3; i++)
          props.crown(at(t - 0.17, d), 3.1 + i * 0.338, 0.111, 0.111, ['#43644d', '#775223', '#fc432a'][i]);
      }
    } else if (kind === 'bus_stop' && best > half) {
      props.pole(p, 0, 2.9, 0.05, 0.05, '#696f79');
      props.box([p[0] - 0.24, p[1]], [p[0] + 0.24, p[1]], 0.09, 2.31, 0.63, '#185291');
      props.box([p[0] - 0.19, p[1]], [p[0] + 0.19, p[1]], 0.102, 2.5, 0.29, '#f5f7ef');
    }
  }
}
