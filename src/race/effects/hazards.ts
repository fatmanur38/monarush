import * as T from 'three';
import {
  Shape,
  cyan,
  navy,
  white,
  red,
  yellow,
  type Sparks,
} from './visuals.ts';

const steel = 0x48445e;
const fire = [0xff711e, yellow, 0xffac4c];
const frost = [0x68cbff, cyan, white];
const smoke = [0x514959, 0x625765, 0x413c4e];
export function explosion(pool: Sparks, x: number, y: number, dx = 0, dy = 0) {
  pool.burst(x, y, 0.4, fire, 24, 4, 0.145, 12, dx, dy);
  pool.burst(x, y, 0.42, smoke, 8, 1.45, 0.39, 0, dx * 0.25, dy * 0.25);
}
export function skid(
  pool: Sparks,
  x: number,
  y: number,
  heading: number,
  speed: number,
) {
  const drift = -Math.sign(speed) * 2.2;
  pool.burst(
    x,
    y,
    0.16,
    frost,
    4,
    1.6,
    0.09,
    8,
    drift * Math.sin(heading),
    drift * Math.cos(heading),
  );
}

export function hazard(kind: string) {
  const group = new T.Group(),
    shape = new Shape();
  const mine = kind === 'Mayın',
    ice = kind === 'Buz';
  if (mine) {
    for (const [r, h, z, c] of [
      [1.12, 0.18, 0.13, navy],
      [0.99, 0.14, 0.28, steel],
      [0.68, 0.09, 0.39, navy],
    ])
      shape.add(
        new T.CylinderGeometry(r, r + 0.04, h, 24),
        c,
        0,
        0,
        z,
        0,
        0,
        Math.PI / 2,
      );
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5;
      shape.ring(j % 2 ? red : yellow, 0.966, 0.22, 0.36, a, 0.35);
      shape.box(
        navy,
        1.08 * Math.cos(a),
        1.08 * Math.sin(a),
        0.21,
        0.33,
        0.24,
        0.26,
        a,
      );
      shape.ring(red, 1.5, 0.085, 0.054, a, 0.46);
    }
    shape.ring(red, 0.65, 0.05, 0.45);
  } else if (ice) {
    shape.box(0x278ede, 0, 0, 0.065, 3, 2.24, 0.06);
    for (let i = -3; i <= 3; i++) {
      shape.box(
        i % 2 ? 0x8cecff : cyan,
        i * 0.375,
        0,
        0.106,
        0.32,
        2,
        0.018,
        -0.16,
      );
      shape.box(
        white,
        i * 0.375,
        i % 2 ? 0.51 : -0.51,
        0.12,
        0.3,
        0.065,
        0.02,
        0.32,
      );
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const h = i % 2 ? 0.43 : 0.72;
        shape.add(
          new T.OctahedronGeometry().scale(0.15, 0.22, h),
          i % 2 ? white : cyan,
          side * 1.28,
          i * 0.43 - 0.88,
          0.14,
          0,
          -side * 0.18,
        );
      }
  } else {
    shape.box(navy, 0, 0, 0.86, 2.96, 0.36, 1.05);
    for (const side of [-1, 1]) {
      shape.box(steel, side * 1.15, 0, 0.24, 0.36, 0.8, 0.46);
      shape.box(yellow, side * 1.15, 0, 1.44, 0.23, 0.23, 0.14);
      shape.box(white, side * 1.15, 0, 1.54, 0.16, 0.16, 0.06);
      for (let j = -2; j <= 2; j++)
        shape.box(
          yellow,
          j * 0.52,
          side * 0.19,
          0.86,
          0.256,
          0.025,
          0.947,
          0,
          0.42,
        );
    }
  }
  const mesh = shape.mesh();
  group.add(mesh);
  const lamp = mine
    ? new Shape()
        .add(
          new T.SphereGeometry(0.43, 12, 8).scale(1, 1, 0.58),
          red,
          0,
          0,
          0.43,
        )
        .mesh()
    : null;
  if (lamp) group.add(lamp);
  let struck = -Infinity;
  function impact(pool: Sparks, now: number) {
    struck = now;
    const { x, y } = group.position;
    if (mine) explosion(pool, x, y);
    else if (ice) pool.burst(x, y, 0.18, frost, 16, 2.5, 0.14);
    else pool.burst(x, y, 0.88, fire, 26, 3.4, 0.092);
  }
  function update(active: boolean, now: number) {
    const age = (now - struck) / 420;
    group.visible = active || age < 1;
    if (lamp)
      lamp.material.color.setScalar(0.58 + 0.42 * Math.sin(now * 0.012));
    if (!mine && !ice)
      mesh.rotation.x =
        age < 1 ? -0.55 * Math.sin(age * Math.PI) * (1 - age) : 0;
    if (ice) mesh.material.color.setScalar(0.9 + 0.1 * Math.cos(now * 0.005));
  }
  return { group, impact, update };
}
