import { randomSequence } from './streetMaterials.ts';
import type { XY } from './district.ts';
import type { StreetMesh } from './streetMesh.ts';
import { tree } from './boulevard.ts';
import { banner, circle, edge, plan } from './squareGeometry.ts';

function station(m: StreetMesh) {
  for (const [i, ring] of plan.platforms.entries()) {
    const { at, len } = edge(ring[0], ring[1]);
    const side = i === 0 ? -1 : 1;
    m.polygon(ring, 0.3, '#dfdcce');
    m.solids.push(ring);
    ring.forEach((p, j) => m.wall(p, ring[(j + 1) % 4], 0, 0.3, '#94928d'));
    m.strip(at(0), at(len), 0.2, 0.313, '#f4c04f', side * 2.35);
    for (let t = 5; t < len - 10; t += 12.5) {
      m.box(at(t, side * 1.37), at(t + 10.7, side * 1.37), 2.87, 3.18, 0.23, '#a2adaf');
      m.box(at(t, side * 1.37), at(t + 10.7, side * 1.37), 2.91, 3.06, 0.12, '#225071');
      m.box(at(t + 3, side * 0.72), at(t + 8, side * 0.72), 0.55, 0.72, 0.08, '#995a36');
      for (let u = t; u < t + 11; u += 2.65) m.pole(at(u, side * 0.41), 0.29, 2.9, 0.085, 0.08, '#38434c');
      for (const v of [-0.07, 2.8]) {
        const a = at(t + 2, side * v),
          b = at(t + 8.7, side * v);
        m.wall(
          ...(a[1] > at(t + 2, side * 1.3)[1] ? ([b, a] as const) : ([a, b] as const)),
          2.34,
          3.1,
          '#fff',
          1,
          'station',
        );
      }
    }
  }
  // A stationary articulated tram on the westbound platform.
  const { at } = edge([-1103.1, -335.6], [-1152.9, -336.5]);
  for (let i = -2; i <= 2; i++) {
    const c = i * 6.5;
    m.box(at(c - 3.2), at(c + 3.2), 2.15, 0.12, 3.02, '#28343a');
    m.box(at(c - 3.08), at(c + 3.08), 2.4, 0.31, 0.74, '#c43135');
    m.box(at(c - 3.08), at(c + 3.08), 2.42, 1.05, 0.16, '#e8e6d9');
    m.box(at(c - 3.08), at(c + 3.08), 2.41, 2.76, 0.36, '#e1e1d8');
    m.box(at(c - 2.5), at(c + 2.5), 1.67, 3.14, 0.38, '#6b7477');
    for (const sign of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        const t = c + j * 1.2;
        m.wall(at(t - 0.544, sign * 1.18), at(t + 0.544, sign * 1.18), 1.29, 2.63, '#445a65');
        m.wall(at(t - 0.544, sign * 1.19), at(t + 0.544, sign * 1.19), 2.2, 2.63, '#67848c');
      }
      m.wall(at(c - 0.68, sign * 1.22), at(c + 0.68, sign * 1.22), 0.5, 2.7, '#222f36');
      m.wall(at(c - 0.025, sign * 1.23), at(c + 0.025, sign * 1.23), 0.5, 2.7, '#c5cacf');
    }
  }
  for (const dir of [-1, 1]) {
    const p = (u: number, d: number, z: number): [number, number, number] => [...at(dir * u, d), z];
    m.quad(p(17, -1.13, 1.05), p(17, 1.13, 1.05), p(16.2, 1.13, 3.1), p(16.2, -1.13, 3.1), '#24363f');
    m.box(at(dir * 16.1), at(dir * 17), 2.29, 0.31, 0.77, '#b22e34');
    m.wall(at(dir * 16.59, -0.95), at(dir * 16.59, 0.95), 2.45, 2.88, '#fff', 1, 'tramLine');
    for (const side of [-1, 1])
      m.wall(at(dir * 17.02, side * 0.62), at(dir * 17.02, side * 1.01), 0.7, 0.92, '#f9f4e4');
    m.wall(at(2, dir * 0.06), at(3.8, dir * 0.06), 3.5, 3.62, '#1d2528');
  }
  for (const [a, b, h, k] of [
    [2, 4, 3.54, 4.6],
    [4, 2.8, 4.6, 5.68],
  ]) {
    m.quad([...at(a), h], [...at(b), k], [...at(b), k + 0.08], [...at(a), h + 0.08], '#33383b');
  }
  m.box(at(2.8, -0.71), at(2.8, 0.71), 0.11, 5.65, 0.05, '#19232b');
}

function monument(m: StreetMesh, g: StreetMesh) {
  const [x, y] = plan.monument;
  const p = (u: number, v: number): XY => [x + u, y + v];
  g.polygon(circle([x, y], 6.3), -0.035, '#ae9d89');
  g.polygon(circle([x, y], 5.97), -0.029, '#4c612a');
  for (let i = 0; i < 100; i++) {
    const a = i * 2.4,
      r = 4.1 + (1.62 * (i % 7)) / 6;
    m.crown(p(Math.sin(a) * r, Math.cos(a) * r), 0.22, 0.45, 0.29, ['#db7622', '#ebae20', '#bd492c'][i % 3]);
  }
  for (let j = 0; j < 4; j++)
    m.box(p(-3.6 + j * 0.2, 0), p(3.6 - j * 0.2, 0), 6.9 - j * 0.4, 0.22 * j, 0.24, '#92877c');
  m.box(p(-2.7, 0), p(2.7, 0), 4.45, 0.94, 8.26, '#594840');
  m.box(p(-2.78, 0), p(2.78, 0), 4.65, 9.18, 0.31, '#776254');
  m.box(p(-2.47, 0), p(2.47, 0), 4.01, 9.48, 0.3, '#927962');
  g.strip(p(0, 0), p(6, 5), 4, 0.02, '#252637', 0, 'shade');
  // Static bronze equestrian sculpture. The silhouette faces the avenue.
  const bronze = '#463b32';
  for (const d of [-0.38, 0.38]) {
    for (const u of [-1, 1]) m.pole(p(u, d), 9.74, 1.55, 0.105, 0.216, bronze);
  }
  for (const [u, v, z, r, h] of [
    [-0.65, 0, 11.44, 0.88, 0.82],
    [0.49, 0, 11.45, 0.91, 0.79],
    [1.1, 0, 11.98, 0.47, 0.81],
    [1.36, 0, 12.55, 0.42, 0.49],
    [1.66, 0, 12.35, 0.29, 0.34],
    [-1.45, 0, 10.95, 0.23, 0.97],
    [-0.21, 0, 13.44, 0.27, 0.31],
  ])
    m.crown(p(u, v), z, r, h, bronze);
  m.pole(p(-0.21, 0), 11.88, 1.34, 0.46, 0.35, bronze, 10);
  m.pole(p(-0.21, 0), 13.62, 0.19, 0.29, 0.27, bronze, 10);
  m.box(p(-0.17, 0), p(0.93, 0), 0.2, 12.61, 0.17, bronze);
}

// Three circular planting beds between the tram and the north curtain wall.
function gardens(m: StreetMesh, g: StreetMesh) {
  const bed: XY[] = [
    [-1052, -343],
    [-1028, -341],
    [-1003, -337],
    [-985, -331],
    [-985, -358],
    [-1052, -361],
  ];
  g.polygon(bed, -0.069, '#8e5342');
  bed.forEach((p, i) => m.box(p, bed[(i + 1) % bed.length], 0.31, -0.08, 0.23, '#ded7c5'));
  const centers: XY[] = [
    [-1040, -352],
    [-1019, -350],
    [-998, -347],
  ];
  g.strip(centers[0], centers[2], 1.24, -0.042, '#dcd6c9');
  for (const p of centers) {
    for (const [r, h, c] of [
      [8.33, -0.06, '#ebdfce'],
      [7.62, -0.05, '#81817c'],
      [6.1, -0.038, '#e9e1d3'],
      [5.85, -0.03, '#acbab8'],
      [3.8, -0.019, '#e5ddd0'],
      [3.29, -0.01, '#636e75'],
      [2.9, 0, '#d3ccc2'],
    ] as const)
      g.polygon(circle(p, r), h, c);
    m.pole(p, 0, 3.7, 0.066, 0.055, '#474a4b');
    m.pole(p, 3.67, 0.23, 0.54, 0.16, '#56616a');
    for (const q of circle(p, 5, 8)) {
      m.pole(q, 0, 0.34, 0.63, 0.81, '#d3cdc0');
      m.crown(q, 0.63, 0.72, 0.55, '#538042');
    }
    for (const q of circle(p, 8.76, 8)) m.crown(q, 0.31, 0.37, 0.5, '#63702e');
  }
}

function entrances(m: StreetMesh) {
  for (const [x, y] of [
    [-1070, -354],
    [-1106, -286],
    [-1030, -254],
  ]) {
    for (const side of [-1, 1]) {
      const a: XY = [x - 2.8, y + side * 4.5],
        b: XY = [x + 2.8, y + side * 4.5];
      m.wall(a, b, 0, 2.47, '#48616a');
      const front: XY = [x + side * 2.83, y + side * 4.5],
        back: XY = [x - side * 2.83, y + side * 4.5];
      m.wall(front, back, 2.45, 3.14, '#fff', 1, 'bazaar');
      m.wall([back[0], back[1] - 0.06 * side], [front[0], front[1] - 0.06 * side], 2.45, 3.14, '#293442', 1);
      m.wall(a, [x - 2.8, y], 0, 2.61, '#46585e');
      m.wall(b, [x + 2.8, y], 0, 2.61, '#374851');
      for (let j = -3; j <= 3; j++) m.pole([x + j * 0.91, y + side * 4.52], 0, 2.5, 0.055, 0.055, '#aeb9b9');
    }
    m.box([x - 3, y], [x + 3, y], 9.4, 3.1, 0.25, '#a3adac');
  }
  // Glass windbreak and steel frame, December 2026 opening photographs.
  const x = -1089,
    y = -291;
  m.box([x - 1.55, y], [x + 1.55, y], 4, 0, 4.5, '#3f515a');
  for (const side of [-1, 1]) {
    for (const d of [-2, 0, 2]) m.pole([x + 1.55 * side, y + d], 0, 4.65, 0.098, 0.098, '#37383a');
    m.wall([x + 1.65 * side, y + 2.03 * side], [x - 1.65 * side, y + 2.03 * side], 3.7, 4.45, '#fff', 1, 'lift');
    m.wall([x - 1.58 * side, y + 0.89 * side], [x - 1.58 * side, y - 0.89 * side], 0, 2.5, '#242930');
  }
  for (const face of [-1, 1]) {
    const v = y + 2.014 * face;
    for (const u of [-1.1, -0.36, 0.36, 1.1]) {
      m.wall([x + u - 0.342, v], [x + u + 0.342, v], 0.14, 2.67, '#4e6872');
      m.wall([x + u - 0.342, v], [x + u + 0.342, v], 2.72, 3.59, '#728793');
      m.wall([x + u - 0.342, v + 0.012 * face], [x + u + 0.342, v + 0.012 * face], 1.19, 1.27, '#b4b7b9');
    }
  }
  m.strip([x, y - 11], [x, y + 5], 0.52, -0.09, '#c6a257');
  m.box([x - 1.73, y], [x + 1.73, y], 4.31, 4.44, 0.22, '#2e3137');
}

export function square(m: StreetMesh, g: StreetMesh, parks: XY[][]) {
  // Cover gaps between the city blocks under the square and the bazaar.
  g.strip([-1230, -317], [-848, -317], 405, -0.246, '#d6cfc4', 0, 'pavement');
  g.strip([-1166, -374], [-956, -374], 55, -0.116, '#fff', 0, 'squareStone');
  g.strip([-1172, -205], [-1104, -183], 108, -0.179, '#d8d6d2', 0, 'squareStone');
  g.polygon(
    [
      [-1167, -389],
      [-1164, -261],
      [-1125, -229],
      [-972, -289],
      [-969, -391],
    ],
    -0.115,
    '#fff',
    'squareStone',
  );
  g.polygon(plan.lawn, -0.113, '#f0ffd9', 'grass');
  for (const ring of parks) {
    const [x, y] = ring[0];
    if (x > -1150 && x < -1010 && y > -370 && y < -273) g.polygon(ring, -0.09, '#cee4ae', 'grass');
  }
  // Red central median with planted bowls on Sivas Bulvarı.
  for (const [a, b] of [
    [
      [-1100, -251],
      [-1078, -257],
    ],
    [
      [-1078, -257],
      [-1038, -275],
    ],
    [
      [-1038, -275],
      [-994, -298],
    ],
  ] as [XY, XY][]) {
    const { at, len } = edge(a, b);
    g.strip(a, b, 6.4, -0.087, '#b36e5c');
    for (const side of [-1, 1]) m.box(at(0, side * 3.2), at(len, side * 3.2), 0.21, -0.1, 0.18, '#ded7ca');
    for (let t = 2; t < len; t += 7) {
      m.pole(at(t), -0.1, 0.46, 0.52, 0.81, '#dbd3c9', 10);
      m.crown(at(t), 0.49, 0.74, 0.44, t % 2 ? '#d38d26' : '#547632');
    }
  }
  for (const [x, y] of [
    [-1064, -315],
    [-1108, -310],
    [-1129, -319],
    [-1116, -291],
    [-1080, -310],
  ]) {
    m.pole([x, y], 0, 7.9, 0.094, 0.073, '#6b6f70');
    m.pole([x, y], 7.84, 0.19, 0.66, 0.42, '#64666a');
    m.pole([x, y], 7.8, 0.06, 0.56, 0.56, '#fff4b6');
  }
  for (let i = 0; i < 9; i++) tree(m, [-1050 + i * 2.5, -315 - i * 1.64], 100 + i, 0.65);
  tree(m, plan.sycamore, 301, 3.05);
  banner(m, [-1031, -318], 21, 5.6);
  for (const [x, y] of [
    [-1046, -362],
    [-1036, -365],
    [-1024, -367],
    [-1013, -369],
    [-1001, -371],
    [-990, -366],
    [-1059, -376],
  ]) {
    tree(m, [x, y], Math.floor(-x), 1.25);
    m.box([x - 1.25, y + 1.73], [x + 1.25, y + 1.73], 0.52, 0.44, 0.1, '#845037');
    for (const side of [-1, 1]) m.pole([x + 0.96 * side, y + 1.73], 0, 0.45, 0.082, 0.082, '#35312c');
  }
  details(m, g);
  pedestrians(m, g);
  station(m);
  monument(m, g);
  entrances(m);
  gardens(m, g);
}

// Small stationary groups on the promenades, away from traffic and tracks.
function pedestrians(m: StreetMesh, g: StreetMesh) {
  const coats = ['#415b64', '#7e392a', '#575561', '#b4a483', '#293343', '#ddd9cb', '#314961'];
  const random = randomSequence(1938);
  const groups: XY[] = [
    [-1065, -286],
    [-1063, -300],
    [-1056, -314],
    [-1034, -308],
    [-1031, -313],
    [-1021, -316],
    [-1000, -323],
    [-1059, -344],
    [-1067, -368],
    [-1031, -371],
    [-1029, -370],
    [-1015, -363],
    [-990, -373],
    [-1002, -367],
    [-1044, -369],
    [-1093, -326],
    [-1107, -329],
    [-1115, -326],
    [-1128, -328],
    [-1090, -303],
    [-1093, -287],
    [-1099, -290],
    [-1077, -291],
    [-1117, -311],
    [-1102, -355],
    [-1113, -369],
    [-1080, -354],
    [-1142, -199],
    [-1132, -198],
    [-975, -441],
    [-990, -440],
  ];
  for (const [x, y] of groups) {
    const count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2,
        scale = 0.92 + random() * 0.15;
      const u = x + i * 0.87,
        v = y + random() * 1.35;
      const p = (d: number, l = 0): XY => [
        u + Math.cos(a) * d - Math.sin(a) * l,
        v + Math.sin(a) * d + Math.cos(a) * l,
      ];
      const coat = coats[Math.floor(random() * coats.length)];
      const pants = random() < 0.5 ? '#25262a' : '#3f5260';
      for (const s of [-1, 1]) {
        m.pole(p(0.102 * s), -0.1, 0.94 * scale, 0.062, 0.095, pants, 5);
        m.pole(p(0.211 * s), 0.87 * scale, 0.56 * scale, 0.055, 0.081, coat, 5);
        m.box(p(s * 0.102, -0.06), p(s * 0.102, 0.16), 0.15, -0.105, 0.13, '#212123');
      }
      m.pole([u, v], 0.73 * scale, 0.71 * scale, 0.205, 0.234, coat, 8);
      m.crown([u, v], 1.557 * scale, 0.128, 0.186, '#cf9a78');
      m.pole([u, v], 1.599 * scale, 0.12, 0.145, 0.1, '#332c2a', 7);
      g.strip([u, v], [u + 0.92, v + 0.66], 0.41, 0.021, '#262637', 0, 'shade');
    }
  }
}

function details(m: StreetMesh, g: StreetMesh) {
  // Open edges on the tram lawn and the two public entrances.
  for (const [a, b] of [
    [
      [-1084, -304],
      [-1084, -317],
    ],
    [
      [-1071, -330],
      [-1053, -330],
    ],
    [
      [-1109, -306],
      [-1109, -317],
    ],
    [
      [-1052, -343],
      [-1004, -338],
    ],
    [
      [-1072, -330],
      [-1031, -329],
    ],
    [
      [-1068, -360],
      [-1067, -369],
    ],
    [
      [-1073, -360],
      [-1072, -370],
    ],
  ] as [XY, XY][]) {
    const { at, len } = edge(a, b);
    m.box(a, b, 0.22, -0.12, 0.24, '#938d81');
    m.box(a, b, 0.049, 0.81, 0.056, '#47484a');
    for (let t = 0; t < len; t += 1.5) m.pole(at(t), 0, 0.83, 0.035, 0.035, '#655f59', 5);
  }
  for (const [x, y] of [
    [-1074, -294],
    [-1097, -307],
    [-1090, -318],
    [-1119, -320],
    [-1123, -299],
    [-1054, -297],
  ]) {
    m.box([x - 1.2, y], [x + 1.2, y], 0.56, 0.31, 0.1, '#985b35');
    m.box([x - 1.2, y - 0.27], [x + 1.2, y - 0.27], 0.085, 0.56, 0.26, '#935536');
    for (const s of [-1, 1]) m.pole([x + 0.89 * s, y - 0.2], -0.1, 0.9, 0.067, 0.067, '#454c4a');
    m.pole([x + 1.89, y], -0.1, 0.95, 0.24, 0.28, '#404747', 8);
    g.strip([x - 0.9, y + 0.17], [x + 1.6, y + 0.17], 0.68, 0.022, '#232936', 0, 'shade');
  }
  // Broad pedestrian crossing at the eastern edge of the square.
  const { at } = edge([-995, -316], [-977, -283]);
  for (let t = 1; t < 33; t += 0.91) g.strip(at(t, -1.85), at(t, 1.85), 0.46, -0.02, '#f5f1e5');
  for (const [x, y] of [
    [-1130, -338.6],
    [-1098, -338.1],
    [-1067, -337.35],
    [-1035, -336],
    [-1006, -330.6],
  ]) {
    m.pole([x, y], -0.1, 7.2, 0.095, 0.058, '#546165');
    m.box([x, y - 2.5], [x, y + 2.5], 0.07, 5.73, 0.08, '#526367');
  }
  for (const [x, y, w, h] of [
    [-1106, -286, 7, 10],
    [-1089, -291, 4, 6],
    [-1070, -354, 6, 11],
    [-1030, -254, 6, 11],
  ]) {
    g.strip([x + 1, y - h / 2 + 1], [x + 1, y + h / 2 + 1], w, 0.01, '#1c2840', 0, 'shade');
  }
}
