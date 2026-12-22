import type { Segment } from './district.ts';
import { StreetMesh } from './streetMesh.ts';

/** Lightweight kerbside vehicles. All cars in a block share a draw call. */
export function parkedCar(mesh: StreetMesh, s: Segment, t: number, d: number, seed: number) {
  const paint = ['#e3e3da', '#444e5e', '#b8bdc4', '#a23529', '#f5f4ec', '#eeeae0', '#737b83', '#27456a'][seed % 8];
  const glass = '#273748';
  const compact = seed % 3 === 1;
  const len = compact ? 3.91 : 4.45;
  const z = compact ? 1.56 : 1.45;
  const point = (a: number, b: number) => s.at(t + a, d + b);
  mesh.strip(point(-len / 2, 0.1), point(len / 2 + 0.5, 0.1), 2.19, 0.01, '#0c1420', 0, 'shade');

  const hood = len / 2 - 1.03,
    boot = -len / 2 + (compact ? 0.12 : 0.59);
  const a = boot + (compact ? 0.24 : 0.57),
    b = hood - 0.72;
  const p = (x: number, y: number, z: number): [number, number, number] => [...point(x, y), z];
  // Taper the bumper, shoulder, bonnet and roof independently.
  const half = len / 2;
  mesh.solids.push([point(-half, -0.9), point(half, -0.9), point(half, 0.9), point(-half, 0.9)]);
  const body = [
    [0.12, 0.77, 0.15, 0.32],
    [0.27, 0.868, 0.019, 0.55],
    [0.55, 0.897, 0, 0.74],
    [0.74, 0.88, 0.032, 0.88],
    [0.865, 0.813, 0.143, 1.12],
  ];
  mesh.strip(point(a, 0), point(b, 0), 1.35, z, paint);
  mesh.strip(point(-half + 0.143, 0), point(half - 0.143, 0), 1.626, 0.865, paint);
  for (const side of [-1, 1]) {
    const end = side * half;
    for (let i = 1; i < body.length; i++) {
      const [h, w, l, light] = body[i],
        [prev, r, u] = body[i - 1];
      mesh.quad(
        p(-half + u, side * r, prev),
        p(half - u, side * r, prev),
        p(half - l, side * w, h),
        p(-half + l, side * w, h),
        paint,
        light,
      );
      mesh.quad(
        p(side * (half - u), -r, prev),
        p(side * (half - u), r, prev),
        p(side * (half - l), w, h),
        p(side * (half - l), -w, h),
        paint,
        light * 0.83,
      );
    }
    const f = side > 0 ? hood : Math.max(boot, -half + 0.15),
      k = side > 0 ? b : a;
    mesh.quad(p(f, -0.813, 0.865), p(f, 0.813, 0.865), p(k, 0.675, z), p(k, -0.675, z), glass);
    const window = (fraction: number, delta = 0) => side * (0.813 - 0.138 * fraction + delta);
    mesh.quad(
      p(boot, window(0), 0.865),
      p(hood, window(0), 0.865),
      p(b, window(1), z),
      p(a, window(1), z),
      '#304458',
    );
    mesh.quad(
      p(boot + (a - boot) * 0.58, window(0.58, 0.004), 0.865 + (z - 0.865) * 0.58),
      p(hood + (b - hood) * 0.58, window(0.58, 0.004), 0.865 + (z - 0.865) * 0.58),
      p(b, window(1, 0.004), z),
      p(a, window(1, 0.004), z),
      '#43566a',
    );
    for (const [base, top] of [
      [boot + 0.045, a + 0.085],
      [hood - 0.043, b - 0.04],
      [-0.35, -0.33],
    ]) {
      const pillar = base === -0.35;
      mesh.quad(
        p(base - 0.052, window(0, 0.009), 0.865),
        p(base + 0.052, window(0, 0.009), 0.865),
        p(top + 0.077, window(1, 0.009), z),
        p(top - 0.077, window(1, 0.009), z),
        pillar ? '#222831' : paint,
        0.88,
      );
    }
    mesh.wall(point(a, side * 0.696), point(b, side * 0.696), z - 0.051, z, paint);
    mesh.wall(point(boot, side * 0.847), point(hood, side * 0.847), 0.827, 0.85, '#252830');
    mesh.wall(point(-0.32, side * 0.905), point(-0.31, side * 0.905), 0.22, 0.76, '#252830');
    for (const x of [-1.06, -0.09])
      mesh.wall(point(x, side * 0.903), point(x + 0.18, side * 0.903), 0.696, 0.743, '#626971');
    mesh.box(point(hood - 0.35, side * 0.799), point(hood - 0.35, side * 0.996), 0.13, 0.897, 0.104, paint);
    mesh.wall(point(end + 0.02 * side, -0.252), point(end + 0.02 * side, 0.252), 0.41, 0.523, '#eaeae4');
    mesh.wall(point(end + 0.01 * side, -0.81), point(end + 0.01 * side, 0.81), 0.25, 0.32, '#262c31');
    for (const j of [-1, 1]) {
      mesh.wall(
        point(end + 0.012 * side, j * 0.5),
        point(end - 0.047 * side, j * 0.876),
        0.588,
        0.792,
        side > 0 ? '#eff3ff' : '#a61522',
      );
      const hub = j * (len / 2 - 0.82);
      for (let i = 0; i < 12; i++) {
        const tyre = (n: number, r: number, y: number) =>
          p(hub + Math.cos((n * Math.PI) / 6) * r, y * side, 0.276 + r * Math.sin((n * Math.PI) / 6));
        mesh.quad(
          tyre(i, 0.304, 0.91),
          tyre(i + 1, 0.304, 0.91),
          tyre(i + 1, 0.304, 0.709),
          tyre(i, 0.304, 0.709),
          '#151822',
        );
        mesh.quad(
          tyre(i, 0.304, 0.91),
          tyre(i + 1, 0.304, 0.91),
          tyre(i + 1, 0.185, 0.91),
          tyre(i, 0.185, 0.91),
          '#1c1e21',
        );
        mesh.quad(
          tyre(i, 0.185, 0.91),
          tyre(i + 1, 0.185, 0.91),
          tyre(i + 1, 0.03, 0.91),
          tyre(i, 0.03, 0.91),
          '#bdc4c9',
          i % 2 ? 0.58 : 1,
        );
      }
    }
  }
}
