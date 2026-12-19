import { corolla } from './corolla';
import { models, type Model } from '../market/vehicles/catalog';
import { loadModel, disposeModel } from '../market/vehicles/showroom';
import { importedLinea } from './lineaModel';
import { lineaTrim } from './linea';
import { buildDriver } from './roachDriver';
import * as THREE from 'three';
import {
  badgeMap,
  contactShadow,
  headlightBeams,
  grilleMap,
  lensMap,
  plateMap,
} from './carFinish';
import {
  batch,
  border,
  mix,
  rollingWindow,
  seam,
  solid,
  surface,
  type Point,
  type Surface,
} from './carMesh';

const square = (x: number) => x * x;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const sides = [-1, 1];
const importedNames = Object.fromEntries(
  models.map((m) => [
    m.modelKey,
    {
      name: m.name,
      plate: 'plate' in m ? m.plate : m.detail,
    },
  ]),
) as Record<Model['modelKey'], { name: string; plate: string }>;

export const vehicles = {
  ...importedNames,
  corolla: { name: 'Toyota Corolla E170', plate: '38 COR 17' },
  rio: { name: 'Kia Rio Sedan', plate: '06 DHF 54' },
  linea: { name: 'Taksi çıkması Linea', plate: '59 APT 333' },
} as const;
export type Vehicle = keyof typeof vehicles;

function finish(color: number, metalness: number, roughness: number) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    side: THREE.DoubleSide,
  });
}

/** The sedan is built in metres, with Z up and the nose towards +Y.
 * The front and rear photos take precedence over the side reference. */
function buildSedan(vehicle: 'rio' | 'linea') {
  const linea = vehicle === 'linea';
  if (linea) {
    const model = importedLinea();
    if (model) return Object.assign(model, {vehicle});
  }
  const axles = linea ? [-1.29, 1.315] : [-1.3, 1.28];
  const car = new THREE.Group();
  car.name = vehicles[vehicle].name + ' · ' + vehicles[vehicle].plate;
  const paint = linea
    ? finish(0xf9a608, 0.26, 0.29)
    : finish(0xbabac0, 0.71, 0.228);
  const black = finish(0x10121a, 0.08, 0.64);
  const rubber = finish(0x15151a, 0, 0.88);
  const chrome = finish(0xe0e4ea, 0.86, 0.19);
  const glass = finish(0x10141c, 0.2, 0.16);
  glass.transparent = true;
  glass.opacity = 0.56;
  glass.depthWrite = false;
  glass.forceSinglePass = true;
  const lining = finish(0x272832, 0, 0.93);
  const trim = linea ? lineaTrim(car, black, chrome) : null;
  const lens = linea
    ? []
    : [false, true].map((front) => {
        const map = lensMap(front);
        return new THREE.MeshStandardMaterial({
          map,
          emissiveMap: map,
          emissive: 0xffffff,
          emissiveIntensity: front ? 0.38 : 0.35,
          roughness: 0.22,
          side: THREE.DoubleSide,
        });
      });
  const grille =
    !linea &&
    new THREE.MeshBasicMaterial({ map: grilleMap(), side: THREE.DoubleSide });
  const plate = !linea && new THREE.MeshBasicMaterial({ map: plateMap() });
  const badge =
    !linea && new THREE.MeshBasicMaterial({ map: badgeMap(), alphaTest: 0.5 });
  const line = (points: Point[], r = 0.003, mat = black) =>
    seam(car, mat, points, r);
  const box = (size: Point, pos: Point, mat: THREE.Material, r = 0) =>
    solid(car, mat, size, pos, r);
  const samples = (count: number, f: (t: number) => Point) =>
    Array.from({ length: count + 1 }, (_, i) => f(i / count));

  // Cross sections shared by the bonnet, boot, fascia and side panels.
  const width = (z: number) =>
    (linea ? 0.864 : 0.852) -
    0.055 * square((z - 0.63) / 0.51) -
    0.025 * smooth((0.29 - z) / 0.1);
  const crown = (u: number, t: number) =>
    0.022 * u * u +
    0.045 * u ** 12 -
    (linea
      ? 0.051 * smooth((t - 0.73) / 0.25) * smooth((Math.abs(u) - 0.53) / 0.35)
      : 0);
  const deck = (t: number) =>
    linea
      ? 1.05 - 0.089 * t - 0.143 * smooth((t - 0.722) / 0.278)
      : 1.053 - 0.038 * t - 0.135 * smooth((t - 0.68) / 0.37);
  const end = (dir: number, u: number, z: number) =>
    dir *
    ((linea ? 2.275 : 2.185) -
      (linea ? 0.135 : 0.105) * u * u -
      (linea ? 0.259 : 0.205) * u ** 10 -
      0.065 * square((z - 0.53) / 0.5) -
      0.042 * smooth((0.34 - z) / 0.135) -
      0.018 * smooth((z - 0.73) / 0.08));
  const sideX = (y: number, z: number) => {
    const dist = Math.min(
      ...axles.map((a) => Math.hypot(y - a, Math.max(0, z - 0.32))),
    );
    return (
      width(z) +
      (linea
        ? 0.015 * smooth((0.89 - 0.04 * y - z) / 0.037) -
          0.011 * smooth((0.43 - z) / 0.04)
        : 0) +
      0.032 * smooth((0.465 - dist) / 0.09) +
      0.008 * smooth((z - 0.79) / 0.05)
    );
  };
  function top(u: number, t: number): Point {
    const z = deck(t) - crown(u, t);
    const y = mix(end(-1, u, z), end(1, u, z), t);
    return [u * sideX(y, z), y, z];
  }
  // Leave a real opening beneath the glazing, with an inset cabin floor
  // and door lining so seats remain visible down to their bases.
  const rear = linea ? 0.135 : 0.153,
    frontEdge = linea ? 0.728 : 0.698,
    half = 0.925;
  for (const [a, b] of [
    [0, rear],
    [frontEdge, 1],
  ]) {
    surface(car, paint, 48, 18, (u, v) => top(u * 2 - 1, mix(a, b, v)));
  }
  for (const side of sides) {
    surface(car, paint, 10, 28, (u, v) =>
      top(side * mix(half, 1, u), mix(rear, frontEdge, v)),
    );
    for (const edge of [
      (t: number) => top(side * half, mix(rear, frontEdge, t)),
      (t: number) => top((2 * t - 1) * half, side > 0 ? frontEdge : rear),
    ]) {
      surface(car, lining, 32, 1, (u, v) => {
        const [x, y, z] = edge(u);
        return [x, y, mix(0.54, z, v)];
      });
    }
  }
  box([1.55, 2.4, 0.11], [0, -0.38, 0.51], black, 0.05);
  box([1.44, 3.94, 0.13], [0, 0, 0.275], black, 0.055);
  for (const side of sides) {
    const flank = (t: number, v: number): Point => {
      const [, y0, max] = top(1, t);
      const d = Math.min(...axles.map((a) => Math.abs(y0 - a)));
      const floor = d >= 0.374 ? 0.205 : 0.319 + Math.sqrt(0.374 ** 2 - d * d);
      const z = mix(floor, max, v);
      const y = mix(end(-1, 1, z), end(1, 1, z), t);
      return [side * sideX(y, z), y, z];
    };
    surface(car, paint, 220, 26, flank);
    surface(car, black, 220, 1, (u, v) => {
      const [x, y, z] = flank(u, 0);
      return [x - side * v * 0.17, y, z + 0.02 * v];
    });
    const onSide = (y: number, z: number, offset = 0.003): Point => [
      side * (sideX(y, z) + offset),
      y,
      z,
    ];
    // Raised wheel lips and inset wheel wells.
    for (const axle of axles) {
      if (linea) {
        for (const edge of [-1, 1]) {
          surface(car, black, 4, 4, (u, v) => [
            side * (0.58 + u * 0.262),
            axle + edge * 0.374,
            0.211 + 0.118 * v,
          ]);
        }
        surface(car, black, 66, 1, (u, v) => {
          const a = Math.PI * u;
          return [
            side * (0.59 + v * 0.256),
            axle + 0.377 * Math.cos(a),
            0.318 + 0.377 * Math.sin(a),
          ];
        });
      }
      const arc = (t: number, d: number) =>
        onSide(
          axle + d * Math.cos(t * Math.PI),
          0.319 + d * Math.sin(t * Math.PI),
          0.002,
        );
      surface(car, paint, 56, 3, (u, v) => arc(u, 0.372 + v * 0.042));
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.393,
          0.393,
          0.12,
          48,
          1,
          false,
          -Math.PI,
          Math.PI,
        ),
        black,
      );
      well.rotation.z = Math.PI / 2;
      well.rotation.x = -Math.PI / 2;
      well.position.set(side * 0.59, axle, 0.316);
      car.add(well);
    }
    for (const coords of [
      [
        [-1.196, 0.976],
        [-1.19, 0.84],
        [-1.17, 0.742],
        [-1, 0.605],
        [-0.887, 0.424],
        [-0.82, 0.275],
      ],
      [
        [-0.285, 0.967],
        [-0.29, 0.79],
        [-0.3, 0.44],
        [-0.28, 0.27],
      ],
      [
        [0.757, 0.954],
        [0.774, 0.78],
        [0.79, 0.48],
        [0.77, 0.27],
      ],
    ]) {
      if (!linea) line(coords.map(([y, z]) => onSide(y, z)));
      else {
        const path = new THREE.CatmullRomCurve3(
          coords.map(([y, z]) => new THREE.Vector3(0, y, z)),
        );
        line(
          samples(44, (t) => {
            const { y, z } = path.getPoint(t);
            return onSide(y, z, 0.004);
          }),
          0.0027,
          lining,
        );
      }
    }
    line(
      samples(16, (t) => onSide(mix(-0.82, 0.77, t), 0.271)),
      0.004,
    );
    if (linea) {
      line(
        samples(35, (t) => onSide(mix(-0.875, 0.862, t), 0.242, 0.009)),
        0.014,
        paint,
      );
      line(
        samples(24, (t) => onSide(mix(0.8, 1.03, t), 0.854, 0.013)),
        0.009,
        chrome,
      );
      box([0.015, 0.069, 0.034], onSide(0.92, 0.853, 0.017), chrome, 0.007);
      box([0.012, 0.071, 0.027], onSide(0.91, 0.796, 0.015), chrome, 0.006);
      if (side === 1)
        line(
          samples(40, (t) =>
            onSide(
              -1.51 + 0.092 * Math.cos(t * 2 * Math.PI),
              0.838 + 0.092 * Math.sin(t * 2 * Math.PI),
              0.004,
            ),
          ),
          0.0035,
          lining,
        );
    } else {
      line(
        samples(22, (t) => onSide(mix(-0.979, 0.945, t), 0.637 - 0.06 * t)),
        0.024,
        black,
      );
      line(
        samples(22, (t) =>
          onSide(mix(-0.979, 0.945, t), 0.646 - 0.06 * t, 0.019),
        ),
        0.012,
        paint,
      );
    }
    for (const y of [-0.96, -0.1]) {
      const z = 0.887 - y * 0.027;
      box([0.022, 0.164, 0.046], onSide(y, z), black, 0.012);
      box([0.044, 0.178, 0.04], onSide(y, z + 0.015, 0.013), paint, 0.019);
    }
    if (!linea)
      line(
        samples(18, (t) => {
          const [x, y, z] = top(side * (0.66 - 0.14 * t), 0.715 + 0.285 * t);
          return [x, y, z + 0.003];
        }),
        0.007,
        paint,
      );
    line(
      samples(10, (t) =>
        top(side * (linea ? 0.965 - 0.25 * t : 0.802), 0.73 + 0.27 * t),
      ),
    );
    line(samples(10, (t) => top(side * 0.824, 0.124 * t)));
    if (linea) {
      line(
        samples(15, (t) => onSide(-1.875 + 0.34 * t, 0.865 - 0.19 * t)),
        0.003,
        lining,
      );
      line(
        samples(15, (t) => onSide(1.873 - 0.23 * t, 0.765 - 0.174 * t)),
        0.003,
        lining,
      );
    }
  }

  // Each station gives longitudinal position, edge height and half-width.
  // Glass and pillars share the same bowed roof and window edges.
  let lowerWindow!: (fraction: number) => void;
  const stations = linea
    ? [
        [-1.7, 0.98, 0.79],
        [-1.54, 1.09, 0.76],
        [-1.05, 1.399, 0.643],
        [-0.907, 1.442, 0.623],
        [-0.714, 1.46, 0.615],
        [-0.263, 1.454, 0.609],
        [0.081, 1.399, 0.635],
        [0.294, 1.307, 0.68],
        [0.65, 1.082, 0.75],
        [1.02, 0.885, 0.794],
      ]
    : [
        [-1.59, 0.986, 0.794],
        [-1.46, 1.079, 0.774],
        [-1.08, 1.368, 0.657],
        [-0.95, 1.427, 0.627],
        [-0.77, 1.457, 0.606],
        [-0.35, 1.47, 0.607],
        [0.043, 1.436, 0.63],
        [0.165, 1.382, 0.649],
        [0.464, 1.18, 0.726],
        [0.832, 0.94, 0.793],
      ];
  const roof = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(...s)),
    false,
    'catmullrom',
    0.42,
  );
  function canopy(u: number, t: number): Point {
    const { x: y, y: z, z: w } = roof.getPoint(t / 9);
    return [
      w * u,
      y + 0.066 * (1 - u * u) * (smooth((t - 6) / 3) - smooth((3 - t) / 3)),
      z + 0.047 * (1 - u * u),
    ];
  }
  for (const [a, b] of [
    [0, 0.49],
    [2.88, 6.56],
    [8.735, 9],
  ]) {
    surface(car, paint, 32, 22, (u, v) => canopy(u * 2 - 1, mix(a, b, v)));
  }
  for (const [a, b] of [
    [0.49, 2.88],
    [6.56, 8.735],
  ]) {
    const pane: Surface = (u, v) => canopy((u * 2 - 1) * 0.925, mix(a, b, v));
    surface(car, glass, 28, 22, pane);
    border(car, black, pane, 0.014);
    for (const side of sides)
      surface(car, paint, 5, 22, (u, v) =>
        canopy(side * mix(0.925, 1, u), mix(a, b, v)),
      );
  }
  for (let j = 1; j <= 9; j++)
    line(
      samples(12, (t) => canopy((2 * t - 1) * 0.89, 0.55 + j * 0.215)),
      0.0014,
      lining,
    );
  for (const side of sides) {
    const pillar = (t: number, v: number): Point => {
      const [x, y, z] = canopy(side, t);
      const base = linea ? 0.933 - y * 0.041 : 0.949 - y * 0.025;
      return [
        mix(side * 0.795, x, v) + side * 0.014 * Math.sin(v * Math.PI),
        y,
        mix(base, z, v),
      ];
    };
    for (const [a, b] of [
      [0, 1.52],
      [5.05, 5.35],
      [8.56, 9],
    ]) {
      surface(car, a === 5.05 ? black : paint, 16, 8, (u, v) =>
        pillar(mix(a, b, u), v),
      );
    }
    for (const [a, b] of [
      [1.52, 5.05],
      [5.35, 8.56],
    ]) {
      const pane: Surface = (u, v) => pillar(mix(a, b, u), mix(0.067, 0.93, v));
      const columns = 32;
      const window = surface(car, glass, columns, 8, pane);
      if (side === -1 && a === 5.35)
        lowerWindow = rollingWindow(window, columns);
      border(car, black, pane, 0.011);
      for (const v0 of [0, 0.93])
        surface(car, paint, 32, 2, (u, v) =>
          pillar(mix(a, b, u), v0 + v * 0.07),
        );
    }
    line(
      samples(60, (t) => canopy(side, t * 9)),
      0.012,
      paint,
    );
    line(
      samples(10, (t) => pillar(2.26, t)),
      0.009,
    );
    if (linea) {
      // Smoked rain guards over the door glass and the black rear quarter trim.
      for (const [a, b] of [
        [1.49, 5.05],
        [5.35, 8.59],
      ]) {
        surface(car, black, 36, 3, (u, v) => {
          const [x, y, z] = pillar(mix(a, b, u), 0.904 + 0.081 * v);
          return [x + side * (0.026 - 0.023 * v), y, z];
        });
      }
      line(
        samples(12, (t) => pillar(2.26, t)),
        0.031,
        black,
      );
      line(
        samples(10, (t) => pillar(8.15, t)),
        0.012,
        black,
      );
    }
    line(
      samples(12, (t) => pillar(1.52 + t * 7.04, 0.015)),
      0.009,
      linea ? black : chrome,
    );
    box([0.135, 0.088, 0.061], [side * 0.815, 0.636, 1.02], black, 0.025);
    if (linea)
      line(
        [
          [side * 0.8, 0.635, 0.935],
          [side * 0.852, 0.635, 1.025],
          [side * 0.915, 0.636, 1.056],
        ],
        0.044,
        black,
      );
    const mirror = box(
      [0.201, 0.123, 0.128],
      [side * 0.927, 0.627, 1.071],
      black,
      0.053,
    );
    mirror.rotation.z = -side * 0.18;
    if (linea) {
      const cap = box(
        [0.209, 0.117, 0.103],
        [side * 0.927, 0.643, 1.098],
        paint,
        0.05,
      );
      cap.rotation.z = -side * 0.18;
      line(
        samples(30, (t) => canopy(side * 0.91, 2.9 + 3.55 * t)),
        0.005,
        black,
      );
    }
    const mirrorGlass = box(
      [0.157, 0.012, 0.084],
      [side * 0.927, 0.566, 1.073],
      chrome,
      0.006,
    );
    mirrorGlass.rotation.z = -side * 0.18;

    // Seats and headrests show through the tinted glass.
    for (const y of [-0.96, -0.095]) {
      const seat = box(
        [0.49, 0.19, 0.48],
        [side * 0.358, y, 0.87],
        lining,
        0.082,
      );
      seat.rotation.x = 0.16;
      box(
        [0.252, 0.149, 0.207],
        [side * 0.358, y - 0.062, 1.191],
        lining,
        0.074,
      );
    }
    line(
      samples(10, (t) => {
        const [x, y, z] = canopy(
          side * (0.855 * t - 0.074),
          (linea ? 8.32 : 8.52) + 0.09 * t,
        );
        return [x, y, z + (linea ? 0.016 : 0)];
      }),
      0.009,
    );
  }
  box([1.24, 0.18, 0.35], [0, -1.049, 0.918], lining, 0.072);
  box([1.36, 0.368, 0.185], [0, 0.628, 0.933], black, 0.045);
  box([0.227, 0.045, 0.083], [0, 0.241, 1.354], black, 0.017);
  const wheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.168, 0.018, 8, 36),
    black,
  );
  wheel.rotation.x = 1.16;
  wheel.position.set(-0.36, 0.376, 1.004);
  car.add(wheel);
  box([0.112, 0.05, 0.084], [-0.36, 0.376, 1.004], black, 0.022);
  line(
    [
      [0, -0.864, 1.48],
      [0, -0.881, 1.53],
    ],
    0.025,
  );
  line(
    [
      [0, -0.881, 1.53],
      [0, linea ? -1.106 : -1.025, linea ? 1.836 : 1.782],
    ],
    linea ? 0.008 : 0.006,
  );

  // Wrap both fascias around the fenders. Recess the rear number plate
  // into a tapered pocket and break up the bumper with a horizontal crease.
  for (const dir of sides) {
    const front = dir > 0;
    const face = (u: number, z: number, lift = 0): Point => {
      const recess = front
        ? 0
        : linea
          ? 0.045 *
            smooth((0.57 - 0.42 * z - Math.abs(u)) / 0.11) *
            smooth((0.418 - z) / 0.067)
          : 0.044 *
            smooth((0.471 + 0.13 * (z - 0.7) - Math.abs(u)) / 0.068) *
            smooth((z - 0.571) / 0.05) *
            smooth((0.876 - z) / 0.034);
      const bumper = linea
        ? 0.03 * smooth((0.537 - z) / 0.043) -
          0.028 * smooth((0.399 - z) / 0.066)
        : 0.011 * smooth((0.512 - z) / 0.026);
      return [
        u * sideX(end(dir, u, z), z),
        end(dir, u, z) + dir * (lift - recess + bumper * (1 - u ** 10)),
        z,
      ];
    };
    const across = (u: number, v: number) =>
      face(
        2 * u - 1,
        mix(0.205, deck(front ? 1 : 0) - crown(2 * u - 1, front ? 1 : 0), v),
      );
    surface(car, paint, 76, 44, across);
    if (trim) {
      trim.fascia(front, face);
      continue;
    }
    if (!grille || !plate || !badge) throw Error('Missing finish');
    const insert = (
      fn: Surface,
      mat: THREE.Material,
      edge: THREE.Material,
      radius = 0.009,
    ) => {
      const mesh = surface(car, mat, 32, 10, fn);
      border(car, edge, fn, radius);
      return mesh;
    };
    for (const side of sides) {
      const lamp: Surface = (u, v) => {
        const round = (2 * v - 1) ** 8;
        const progress = mix(0.021 * round, 1 - 0.042 * round, u);
        const x = front
          ? mix(0.586 + 0.084 * v, 0.994, progress)
          : mix(0.653 + 0.071 * v, 0.996, progress);
        const base = front
          ? 0.638 + 0.045 * progress
          : 0.654 + 0.052 * progress;
        const upper = front
          ? 0.812 + 0.05 * Math.sin(progress * Math.PI) + 0.004 * progress
          : 0.88 + 0.054 * Math.sqrt(progress);
        return face(
          side * x,
          mix(base, upper, v),
          0.016 + 0.012 * Math.sin(v * Math.PI),
        );
      };
      const headlight = insert(
        lamp,
        lens[Number(front)],
        front ? black : lining,
        0.008,
      );
      if (!front) headlight.name = 'brake-light';
      if (front) {
        insert(
          (u, v) =>
            face(
              side * mix(0.768 - 0.067 * v, 0.949 - 0.014 * v, u),
              0.297 + 0.046 * u + 0.11 * v,
              0.011,
            ),
          black,
          lining,
        );
        line(
          samples(12, (t) =>
            face(side * mix(0.724, 0.934, t), 0.39 + 0.05 * t, 0.024),
          ),
          0.009,
          black,
        );
      } else {
        for (const u of [0.29, 0.858]) {
          const [x, y, z] = face(side * u, 0.413, 0.008);
          const sensor = new THREE.Mesh(
            new THREE.TorusGeometry(0.013, 0.0026, 6, 20),
            lining,
          );
          sensor.rotation.x = Math.PI / 2;
          sensor.rotation.y =
            -side * Math.atan((0.21 * u + 2.05 * u ** 9) / width(z));
          sensor.position.set(x, y, z);
          car.add(sensor);
        }
        line(
          samples(10, (t) =>
            face(side * (0.622 + 0.219 * t), 0.251 + 0.014 * t, 0.018),
          ),
          0.012,
          lining,
        );
      }
    }
    if (front) {
      insert(
        (u, v) =>
          face(
            (u * 2 - 1) * (0.439 + v * 0.068 - 0.025 * (2 * v - 1) ** 8),
            0.551 +
              v * 0.237 +
              0.019 * (2 * u - 1) ** 4 -
              0.017 * v * smooth((0.22 - Math.abs(u - 0.5)) * 12),
            0.017,
          ),
        grille,
        chrome,
        0.011,
      );
      insert(
        (u, v) =>
          face(
            (u * 2 - 1) * (0.693 - 0.178 * v - 0.031 * (2 * v - 1) ** 10),
            0.23 + 0.188 * v,
            0.016,
          ),
        grille,
        black,
        0.015,
      );
      line(
        samples(28, (t) =>
          face((t * 2 - 1) * 0.696, 0.824 + 0.028 * (t * 2 - 1) ** 4, 0.004),
        ),
        0.005,
      );
    } else {
      line(
        samples(20, (t) =>
          face((t * 2 - 1) * 0.712, 0.881 + 0.004 * (t * 2 - 1) ** 2, 0.006),
        ),
      );
      line(
        samples(28, (t) =>
          face((t * 2 - 1) * 0.97, 0.522 + 0.012 * (t * 2 - 1) ** 2, 0.002),
        ),
      );
      line(
        samples(20, (t) =>
          face((t * 2 - 1) * 0.62, 0.525 + 0.026 * (t * 2 - 1) ** 4, 0.01),
        ),
        0.009,
      );
      for (const side of sides) {
        line(
          [
            [0.622, 0.55],
            [0.664, 0.578],
            [0.684, 0.673],
            [0.732, 0.836],
            [0.82, 0.895],
            [0.822, 1.026],
          ].map(([u, z]) => face(side * u, z, 0.004)),
        );
      }
      const lock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.012, 18),
        black,
      );
      lock.rotation.x = Math.PI / 2;
      lock.position.set(...face(0.534, 0.756, 0.006));
      car.add(lock);
      insert(
        (u, v) =>
          face(
            (u * 2 - 1) * (0.945 - 0.049 * v),
            0.207 + v * (0.09 - 0.023 * (2 * u - 1) ** 4),
            0.008,
          ),
        black,
        black,
        0.006,
      );
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, 0.185, 24, 1, true),
        chrome,
      );
      pipe.position.set(0.461, -2.033, 0.207);
      car.add(pipe);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.039, 24), black);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(0.461, -2.122, 0.207);
      car.add(hole);
    }

    const plateZ = front ? 0.463 : 0.732;
    const plateY = face(0, plateZ, front ? 0.042 : 0.016)[1];
    box([0.661, 0.037, 0.171], [0, plateY, plateZ], black, 0.012);
    for (const isPlate of [true, false]) {
      const z = isPlate ? plateZ : front ? 0.66 : 0.957;
      const mesh = new THREE.Mesh(
        isPlate
          ? new THREE.PlaneGeometry(0.647, 0.162)
          : new THREE.PlaneGeometry(0.177, 0.085),
        isPlate ? plate : badge,
      );
      mesh.rotation.set(Math.PI / 2, front ? Math.PI : 0, 0);
      mesh.position.set(
        0,
        isPlate ? plateY + dir * 0.02 : face(0, z, front ? 0.034 : 0.009)[1],
        z,
      );
      car.add(mesh);
    }
  }

  batch(car);
  const alloy = linea ? finish(0xaaaaad, 0.54, 0.37) : paint;
  car.add(contactShadow());
  for (const side of sides) {
    const tyre = new THREE.Group();
    tyre.name = 'wheel';
    const disc = (
      radius: number,
      depth: number,
      x: number,
      mat: THREE.Material,
    ) => {
      const part = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, depth, 48),
        mat,
      );
      part.rotation.z = Math.PI / 2;
      part.position.x = side * x;
      tyre.add(part);
    };
    const ring = (
      r: number,
      thickness: number,
      x: number,
      mat: THREE.Material,
    ) => {
      const part = new THREE.Mesh(
        new THREE.TorusGeometry(r, thickness, 10, 52),
        mat,
      );
      part.rotation.y = Math.PI / 2;
      part.position.x = side * x;
      tyre.add(part);
    };
    disc(0.319, 0.152, 0, rubber);
    for (const x of [-0.073, 0.073]) ring(0.293, 0.029, x, rubber);
    disc(0.294, 0.198, 0, rubber);
    for (const x of [-0.052, -0.018, 0.018, 0.052])
      ring(0.315, 0.005, x, black);
    disc(0.224, 0.205, 0, black);
    disc(0.179, 0.01, 0.105, lining);
    ring(0.213, 0.014, 0.11, chrome);
    ring(0.201, 0.006, 0.114, alloy);
    disc(0.073, 0.044, 0.11, alloy);
    disc(0.039, 0.008, 0.134, chrome);
    if (linea) disc(0.022, 0.01, 0.138, finish(0x651520, 0.5, 0.22));
    const spokes = linea ? 20 : 8;
    for (let i = 0; i < spokes; i++) {
      const a = (2 * Math.PI * i) / spokes,
        c = Math.cos(a),
        s = Math.sin(a);
      const spoke = solid(
        tyre,
        alloy,
        linea ? [0.023, 0.159, 0.017] : [0.034, 0.172, 0.044],
        [side * 0.112, c * 0.128, s * 0.128],
        0.012,
      );
      spoke.rotation.x = a;
      if (i % (spokes / 4) === 0) {
        const bolt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.01, 0.014, 0.009, 6),
          black,
        );
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(side * 0.135, 0.054 * c, 0.054 * s);
        tyre.add(bolt);
      }
    }
    batch(tyre);
    for (const y of axles) {
      const unit = tyre.clone();
      unit.position.set(side * 0.746, y, 0.324);
      car.add(unit);
    }
  }
  const driver = buildDriver(lowerWindow);
  driver.root.position.set(-0.36, 0.075, 1.005);
  car.add(driver.root);
  const beams = headlightBeams();
  car.add(beams);
  const dim = lens[1]?.emissiveIntensity;
  function updateSignals(
    state: { horn?: boolean; flash?: boolean; highBeam?: boolean },
    dt: number,
  ) {
    beams.visible = !!state.highBeam;
    if (trim) trim.flash(!!state.highBeam);
    else lens[1].emissiveIntensity = state.highBeam ? 5.2 : dim;
    return driver.update(!!state.horn, dt, !!state.flash);
  }
  return Object.assign(car, { vehicle, driver, updateSignals });
}

const cleanups = new WeakMap<THREE.Object3D, () => void>();
export function buildCar(vehicle: Vehicle = 'rio', repaint?: () => void) {
  if (vehicle === 'corolla') {
    return Object.assign(
      corolla(vehicles.corolla.plate, () => buildSedan('rio'), repaint),
      { vehicle },
    );
  }
  const model = models.find((entry) => entry.modelKey === vehicle);
  if (!model) return buildSedan(vehicle === 'linea' ? 'linea' : 'rio');
  const root = new THREE.Group();
  root.name = vehicles[vehicle].name;
  const beams = headlightBeams();
  beams.position.y += model.length / 2 - 2.2;
  root.add(beams);
  let loading = true;
  let disposed = false;
  let body: Awaited<ReturnType<typeof loadModel>> | undefined;
  cleanups.set(root, () => {
    disposed = true;
    if (body) {
      root.remove(body);
      disposeModel(body);
    }
  });
  loadModel(model)
    .then((result) => {
      if (disposed) {
        disposeModel(result);
        return;
      }
      body = result;
      root.add(body);
    })
    .catch(() => {
      if (!disposed) root.add(buildSedan('rio'));
    })
    .finally(() => {
      loading = false;
      if (!disposed) repaint?.();
    });
  return Object.assign(root, {
    vehicle,
    updateSignals(
      state: {
        speed?: number;
        wheelAngle?: number;
        highBeam?: boolean;
        horn?: boolean;
        flash?: boolean;
      },
      dt: number,
    ) {
      beams.visible = !!state.highBeam;
      return loading || !!body?.updateRig(state, dt);
    },
  });
}

/** Cloned wheels share geometry and finish. Release each resource once. */
export function disposeCar(car: THREE.Object3D) {
  car.userData.disposed = true;
  cleanups.get(car)?.();
  cleanups.delete(car);
  const resources = new Set<
    THREE.BufferGeometry | THREE.Material | THREE.Texture
  >();
  car.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    resources.add(obj.geometry);
    resources.add(obj.material);
    if (obj.material.map) resources.add(obj.material.map);
  });
  resources.forEach((r) => r.dispose());
}
