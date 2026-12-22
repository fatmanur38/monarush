import type { XY } from './district.ts';
import type { StreetMesh } from './streetMesh.ts';
import { banner, circle, edge, plan } from './squareGeometry.ts';

const cream = '#d4c4ae',
  lead = '#697680',
  gold = '#d2a64d';

// The points follow OSM relation 15045959 counterclockwise. Each interval
// delimits the projecting faces of one bastion. Heights are visual estimates.
const towers = [
  [1, 4],
  [5, 8],
  [9, 13],
  [16, 19],
  [20, 23],
  [24, 27],
  [28, 31],
  [33, 36],
  [37, 40],
  [41, 44],
  [44, 46],
  [49, 51],
  [52, 56],
  [57, 60],
  [62, 65],
  [66, 69],
  [70, 73],
  [74, 77],
  [78, 81],
];
function castle(m: StreetMesh, g: StreetMesh) {
  const outline = plan.castle;
  g.polygon(outline, -0.09, '#e9ded3', 'squareStone');
  for (const [start, end] of towers) {
    const points = outline.slice(start, end + 1);
    if (end === outline.length) points.push(outline[0]);
    m.polygon(points, 14.4, '#92877b');
    m.wall(points[0], points.at(-1)!, 0, 14.4, '#c6bbb3', 0.8, 'basalt', 1.8, 2.5);
  }
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const { len, at } = edge(a, b);
    const tower = towers.some(([start, end]) => i >= start && i < end);
    const h = tower ? 14.4 : 11.8;
    const light = 0.79 + (0.25 * (0.69 * (b[0] - a[0]) - 0.72 * (b[1] - a[1]))) / len;
    m.wall(a, b, -0.25, h, '#fff', light, 'basalt', len / 4.4, h / 4.4);
    m.wall(at(0, 2.45), at(len, 2.45), 0, h, '#dad1c9', 0.72, 'basalt', len / 4.4, h / 4.4);
    m.strip(a, b, 2.6, h, '#857b70', 1.23);
    m.box(a, b, 0.45, h - 0.35, 0.34, '#90867c');
    const n = Math.max(1, Math.round(len / 2.32));
    for (let j = 0; j < n; j++) {
      const t = (len * j) / n,
        l = len / n;
      m.box(at(t), at(t + l * 0.59), 0.88, h, 1.1, '#82786e');
      m.box(at(t - 0.05), at(t + l * 0.59 + 0.05), 0.99, h + 1.08, 0.16, '#a59c8e');
      if (tower && j % 2 === 0) m.wall(at(t + 0.33, -0.04), at(t + 0.53, -0.04), h - 3.15, h - 2.03, '#251f20');
    }
    if (i === 42 || i === 38) {
      const mid = len / 2;
      const w = i === 42 ? 5 : 3.8;
      m.quad(
        [...at(mid + w / 2, -0.13), h - 0.32],
        [...at(mid + w / 2, -0.13), h - w * 1.5],
        [...at(mid - w / 2, -0.13), h - w * 1.5],
        [...at(mid - w / 2, -0.13), h - 0.32],
        '#fff',
        1,
        'flag',
      );
      if (i === 42) {
        m.wall(at(mid - 2.7, -0.07), at(mid + 2.7, -0.07), 0, 5.1, '#302a25', 1, 'arch');
        m.wall(at(mid - 2.4, -0.1), at(mid + 2.4, -0.1), 5.22, 5.89, '#fff', 1, 'museum');
      }
    }
    if (i >= 24 && i < 47)
      g.quad(
        [...a, 0.027],
        [...b, 0.027],
        [b[0] + 6, b[1] + 5, 0.027],
        [a[0] + 6, a[1] + 5, 0.027],
        '#272937',
        1,
        'buildingShade',
      );
  });
  banner(m, [-1026, -379], 23, 5.6);
}

function dome(m: StreetMesh, p: XY, z: number, r: number) {
  const n = r > 5 ? 32 : 16;
  m.pole(p, z - r * 0.22, r * 0.22, r * 1.025, r * 1.025, cream, n);
  for (let j = 0; j < 10; j++) {
    const a = (j * Math.PI) / 20,
      b = ((j + 1) * Math.PI) / 20;
    m.pole(
      p,
      z + r * 0.83 * Math.sin(a),
      r * 0.83 * (Math.sin(b) - Math.sin(a)),
      r * Math.cos(a),
      r * Math.cos(b),
      lead,
      n,
    );
  }
  m.pole(p, z + r * 0.82, r * 0.22, r * 0.035, 0.03, gold, 8);
  if (r > 5) {
    const skirt = circle(p, r * 1.03, 32);
    skirt.forEach((a, i) => {
      const { at, len } = edge(a, skirt[(i + 1) % 32]);
      m.wall(at(len * 0.28), at(len * 0.72), z - 1.82, z - 0.07, '#fff', 1, 'arch');
    });
  }
}

function minaret(m: StreetMesh, p: XY) {
  m.pole(p, 0, 11, 1.95, 1.8, cream, 12);
  m.pole(p, 11, 3, 1.8, 1.05, cream, 16);
  m.pole(p, 14, 23, 1.05, 0.79, cream, 16);
  for (const z of [21, 28, 34]) {
    m.pole(p, z - 0.83, 0.93, 0.93, 1.72, cream, 16);
    m.pole(p, z, 0.18, 1.75, 1.75, '#88725f', 16);
    m.pole(p, z + 0.18, 0.83, 1.62, 1.62, '#ebd9c2', 16);
    m.pole(p, z + 1, 0.13, 1.73, 1.73, '#956c52', 16);
  }
  m.pole(p, 37, 7.6, 1.03, 0.055, lead, 16);
  m.pole(p, 44.54, 1, 0.08, 0.024, gold);
}

function mosque(m: StreetMesh) {
  const ring = plan.mosque;
  const { at } = edge(ring[2], ring[3]);
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 4],
      { at, len } = edge(a, b);
    m.wall(a, b, -0.2, 12.8, '#fff', i === 2 ? 0.88 : 0.76, 'stone', len / 5.5, 4);
    for (const z of [0.5, 6.66, 12.6]) m.box(a, b, 0.62, z, 0.39, cream);
    const bays = Math.round(len / 4);
    for (let j = 0; j < bays; j++) {
      const t = ((j + 0.5) * len) / bays;
      m.box(at(t - 1.98), at(t - 1.62), 1.09, 0, 12.9, cream);
      for (const z of [1.2, 7.4]) m.wall(at(t - 1, 0.045), at(t + 1, 0.045), z, z + 4, '#fff', 1, 'arch');
    }
  });
  m.polygon(ring, 12.8, cream);
  const center = at(13.75, -18.6);
  m.pole(center, 12.7, 4.8, 12, 11.5, cream, 12);
  dome(m, center, 19.6, 11.3);
  for (const u of [4, 23.5]) for (const d of [-8.3, -27.6]) dome(m, at(u, d), 13.6, 4.4);
  for (let j = 0; j < 5; j++) dome(m, at(2.75 + j * 5.48, -2.7), 13.3, 2.54);
  for (const u of [0.3, 27.2]) minaret(m, at(u, -3.8));
}

function madrasa(m: StreetMesh) {
  const { madrasa: r, courtyard } = plan;
  r.forEach((a, i) => {
    const j = (i + 1) % 4,
      b = r[j];
    const { at, len } = edge(a, b);
    m.wall(a, b, -0.21, 6.2, '#f1e8de', 0.9, 'stone', len / 4, 2);
    m.wall(courtyard[i], courtyard[j], 0, 6.2, '#e8dacb', 0.8, 'stone', len / 4, 2);
    m.polygon([a, b, courtyard[j], courtyard[i]], 6.2, '#908578');
    m.box(a, b, 0.52, 6.1, 0.28, cream);
    m.pole(a, -0.1, 6.6, 1.22, 1.22, cream, 12);
    m.box(a, b, 0.18, 5.58, 0.18, '#9c876f');
    if (i !== 2) return;
    const t = len * 0.5;
    m.box(at(t - 4), at(t + 4), 3.1, 0, 9.45, cream);
    for (let n = 0; n < 4; n++) {
      const w = 3.86 - 0.38 * n;
      m.wall(
        at(t - w, 1.57 + n * 0.05),
        at(t + w, 1.57 + n * 0.05),
        0,
        9 - 0.44 * n,
        n % 2 ? '#bda182' : '#836a54',
      );
    }
    m.wall(at(t - 2.1, 1.81), at(t + 2.1, 1.81), 0, 7.1, '#856653', 1, 'arch');
    m.wall(at(t + 3.4, 1.82), at(t - 3.4, 1.82), 7.25, 8.12, '#fff', 1, 'madrasa');
  });
}
export function landmarks(m: StreetMesh, g: StreetMesh) {
  castle(m, g);
  museum(m, g);
  arcade(m, g);
  mosque(m);
  madrasa(m);
}

// Terraced lawns, low glass galleries and stepped access to the museum.
// The three open areas follow the inner rings of the castle relation.
function museum(m: StreetMesh, g: StreetMesh) {
  const lawn: XY[] = [
    [-1036, -410],
    [-1011, -412],
    [-934, -420],
    [-960, -453],
    [-1037, -445],
  ];
  g.polygon(lawn, -0.048, '#d3eda5', 'grass');
  for (const ring of plan.galleries) {
    const mid: XY = ring.reduce<XY>((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    const inset = ring.map(([x, y]): XY => [mid[0] + (x - mid[0]) * 0.83, mid[1] + (y - mid[1]) * 0.83]);
    m.polygon(ring, 0.46, '#cfcac0');
    m.polygon(inset, 0.49, '#75959c');
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      m.wall(a, b, -0.1, 0.46, '#887b6d');
      const { at, len } = edge(a, b);
      for (let j = 0; j < len; j += 2) m.pole(at(j), 0.45, 0.85, 0.043, 0.043, '#58656b');
      m.box(a, b, 0.064, 1.28, 0.07, '#536064');
    });
  }
  const { at } = edge([-1037, -447], [-927, -456]);
  m.strip(at(0), at(111), 8, -0.017, '#b5b3ab', 0, 'pavement');
  for (let i = 10; i < 92; i += 18) {
    m.box(at(i, -5), at(i + 12, -5), 4.2, 0, 2.78, '#556469');
    m.box(at(i, -5), at(i + 12, -5), 4.42, 2.78, 0.32, '#a85431');
    for (let t = i; t <= i + 12; t += 2) m.pole(at(t, -2.86), 0, 2.8, 0.07, 0.07, '#352b28');
  }
  m.box(at(45, 3), at(53, 3), 4.38, 0, 5.1, '#b45a31');
  m.box(at(53, 3), at(59, 3), 4.38, 0, 3.4, '#a04e2d');
  for (let i = 0; i < 6; i++)
    m.box(at(45 + i * 0.45, -0.6), at(45 + i * 0.45, 0.95), 0.45, 0, 0.21 * (i + 1), '#cfbdaa');
  for (const p of [
    [-982, -411],
    [-966, -412],
    [-927, -424],
    [-1019, -409],
    [-1030, -402],
    [-959, -447],
  ] as XY[]) {
    m.pole(p, 0, 3, 0.13, 0.08, '#584331');
    m.crown(p, 3.7, 2.3, 2.7, '#6b9047');
  }
  // The small inner Fatih mosque already has a mapped building footprint.
  dome(m, [-1010, -399.6], 10.15, 5.8);
}

function arcade(m: StreetMesh, g: StreetMesh) {
  g.polygon(plan.courtyard, -0.04, '#ddd0bc', 'pavement');
  plan.courtyard.forEach((a, i) => {
    const b = plan.courtyard[(i + 1) % 4];
    const { at, len } = edge(a, b);
    const n = Math.round(len / 4);
    for (let j = 0; j < n; j++) {
      const t = (len * j) / n;
      m.pole(at(t, -0.61), 0, 4.9, 0.22, 0.23, cream, 8);
      m.wall(at(t + 0.34, -0.08), at(t + len / n - 0.34, -0.08), 0, 4.6, '#d2bda8', 1, 'arch');
    }
    m.box(at(0, -0.48), at(len, -0.48), 1.27, 4.86, 0.34, cream);
  });
  const { at } = edge(plan.madrasa[2], plan.madrasa[3]);
  // Sahabiye fountain, east of the entrance.
  m.box(at(2.7, 0.6), at(7.7, 0.6), 1.5, 0, 4.36, cream);
  m.wall(at(4, 1.37), at(6.4, 1.37), 0.52, 3.74, '#987e68');
  m.box(at(3.74, 1.78), at(6.66, 1.78), 0.92, 0, 0.64, '#b4a694');
  m.box(at(2.5, 0.6), at(7.9, 0.6), 1.8, 4.33, 0.25, '#978574');
  for (const side of [-1, 1]) {
    for (let j = 0; j < 15; j++) {
      const u = 14.6 + side * 3.52,
        z = 0.55 * j;
      m.wall(at(u - 0.18, 1.91), at(u + 0.18, 1.91), z, z + 0.34, '#d0b18a');
    }
  }
}
