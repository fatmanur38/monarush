import { clockTower } from './clockTower';
import { areaOf, closest, heightOf, MX, MY, type District, type Segment, type XY } from './district';
import { appearance, PALETTES } from './kayseriBuildings';
import { StreetMesh } from './streetMesh';
import { SHOP_TYPES } from './streetMaterials';

export function buildBlock(
  mesh: StreetMesh,
  ground: StreetMesh,
  data: District,
  roads: Segment[],
  block: District['buildings'][number],
  distance: number,
  pixels?: ImageData,
) {
  const [kind, , , points] = block;
  const signed = areaOf(points),
    area = Math.abs(signed);
  if (area < 3) return;
  const ring = signed < 0 ? [...points].reverse() : points;
  const x = ring.reduce((a, p) => a + p[0], 0) / ring.length;
  const y = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  if (kind === 'kayseri_clock') return clockTower(mesh, ground, x, y);
  const seed = Math.abs(Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663));
  const major = roads.some((s) => s.main && closest(x, y, s.a, s.b) < 36);
  const height = heightOf(block, area, major, seed);
  const floors = Math.max(1, Math.round((height - 0.55) / 3.15));
  const { palette, roof } = appearance([ring.map(([a, b]) => [35.5 + a / MX, 38.725 + b / MY])], pixels);
  const [paint, accent, trim] = PALETTES[palette];
  const mosque = kind === 'mosque';
  const stone = mosque || kind === 'public' || kind === 'train_station';
  const style = stone ? 3 : kind === 'commercial' ? 2 : seed % 4;
  const close = distance < 115;
  const floor = height / floors;
  mesh.polygon(ring, height, roof);
  const shadow: XY = [height * 0.48, height * 0.35];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    // The ring is counter-clockwise. Offset towards the street.
    const point = (t: number, d = 0): XY => [a[0] + dx * t + (dy * d) / len, a[1] + dy * t - (dx * d) / len];
    const mid = point(0.5);
    const light = 0.77 + (0.23 * (dx * 0.57 - dy * 0.82)) / len;
    const bays = Math.max(1, Math.round(len / 3.35));
    const road =
      close &&
      len > 4 &&
      roads.some(
        (s) =>
          !s.track &&
          !s.foot &&
          closest(...mid, s.a, s.b) < 21 &&
          closest(...point(0.5, 3), s.a, s.b) < closest(...mid, s.a, s.b) - 1.3,
      );
    const shop =
      road && !stone && floors > 1 && (kind === 'commercial' || kind === 'retail' || kind === 'apartments');
    const wall = stone ? '#e0cda9' : paint;
    if (len < 1.7 || height < 3.8 || kind === 'industrial') {
      mesh.wall(a, b, -0.3, height, wall, light);
    } else {
      mesh.wall(
        a,
        b,
        shop ? floor : -0.15,
        height,
        wall,
        light,
        'wall' + style,
        bays / 4,
        (floors - Number(shop)) / 2,
      );
    }
    if (close && dy * shadow[0] - dx * shadow[1] > 0) {
      ground.quad(
        [...a, 0.033],
        [...b, 0.033],
        [b[0] + shadow[0], b[1] + shadow[1], 0.033],
        [a[0] + shadow[0], a[1] + shadow[1], 0.033],
        '#172844',
        1,
        'buildingShade',
      );
    }
    if (distance < 170) {
      mesh.box(a, b, 0.22, height - 0.14, 0.24, accent);
      mesh.box(a, b, 0.125, -0.24, 0.51, trim);
    }
    if (shop) {
      ground.strip(a, b, 5.5, -0.177, '#ebe6e1', -2.73, 'pavement');
      mesh.wall(a, b, -0.15, floor, '#fff', light, 'shop', Math.max(1, Math.round(len / 14)), 1);
      const n = Math.max(1, Math.round(len / 7));
      for (let j = 0; j < n; j++) {
        const start = point(j / n, 0.075),
          end = point((j + 1) / n, 0.075);
        const m = point((j + 0.5) / n);
        const business = data.places.findIndex(([, p]) => Math.hypot(p[0] - m[0], p[1] - m[1]) < 6);
        const sign = business < 0 ? (seed + j * 5) % SHOP_TYPES.length : SHOP_TYPES.length + business;
        mesh.sign(start, end, floor - 0.88, floor - 0.1, sign);
        mesh.box(point(j / n, 0.16), point((j + 1) / n, 0.16), 0.52, floor - 0.075, 0.13, accent);
        mesh.box(point(j / n), point(j / n, 0.18), 0.24, 0, floor, wall);
      }
    }
    if (road && kind === 'apartments' && floors >= 3) {
      for (let j = 1; j < bays; j += 3) {
        const l = (j - 0.8) / bays,
          r = (j + 0.13) / bays;
        for (let k = 1; k < floors; k++) {
          const z = k * floor;
          mesh.box(point(l, 0.47), point(r, 0.47), 0.97, z, 0.15, paint);
          mesh.box(point(l, 0.91), point(r, 0.91), 0.12, z + 0.15, 0.67, seed % 3 === 1 ? '#677783' : accent);
          mesh.box(point(l, 0.91), point(r, 0.91), 0.08, z + 0.88, 0.07, '#3a3f46');
          for (const e of [l, r]) mesh.wall(point(e, 0), point(e, 0.95), z, z + 0.9, trim, 0.75);
        }
      }
    }
  }
  if (mosque && area > 85) {
    const radius = Math.min(8, Math.sqrt(area) * 0.35);
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 16,
        b = ((j + 1) * Math.PI) / 16;
      mesh.pole(
        [x, y],
        height + radius * Math.sin(a),
        radius * (Math.sin(b) - Math.sin(a)),
        radius * Math.cos(a),
        radius * Math.cos(b),
        '#708080',
        18,
      );
    }
    const p = ring[0];
    mesh.pole(p, 0, height + 12, 0.91, 0.61, '#eee3c4', 10);
    mesh.pole(p, height + 7, 1.1, 0.74, 1.28, '#e6d8c1', 12);
    mesh.pole(p, height + 8, 0.84, 1.28, 1.26, '#f5e7c9', 12);
    mesh.pole(p, height + 12, 5.6, 0.82, 0.04, '#667078', 10);
  } else if (area > 140 && distance < 160) {
    mesh.box([x - 1.55, y], [x + 1.55, y], 2.6, height, 1.51, accent);
    mesh.box([x - 1.72, y], [x + 1.72, y], 2.86, height + 1.5, 0.2, trim);
    mesh.pole([x + 1, y], height + 1.6, 2.8, 0.04, 0.022, '#40444c');
  }
}
