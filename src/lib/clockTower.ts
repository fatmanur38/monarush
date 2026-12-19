import type { StreetMesh } from './streetMesh';
import type { XY } from './district';

// Kayseri Büyükşehir Belediyesi describes a 15 m tower with three courses,
// a square belfry and a neighbouring clock room. The OSM ring encloses both.
// https://www.kayseri.bel.tr/kesfet-listeleme/saat-kulesi
export function clockTower(mesh: StreetMesh, ground: StreetMesh, x: number, y: number) {
  const p = (u: number, v: number): XY => [x + u, y + v];
  const trim = '#c2a789',
    dark = '#896143';
  ground.strip(p(-1, 0), p(8, 7), 4, 0.033, '#172844', 0, 'buildingShade');
  mesh.box(p(-5.4, 0), p(5.4, 0), 9.7, -0.24, 0.51, trim);
  // Stone balustrade and perimeter posts.
  for (const side of [-1, 1]) {
    mesh.box(p(-5.37, side * 4.77), p(5.37, side * 4.77), 0.21, 0.28, 0.5, dark);
    mesh.box(p(side * 5.27, -4.77), p(side * 5.27, 4.77), 0.21, 0.28, 0.5, dark);
    for (let j = -2; j <= 2; j++) {
      for (const q of [p(j * 2.64, side * 4.77), p(side * 5.27, j * 2.39)]) {
        mesh.pole(q, 0.24, 0.77, 0.23, 0.23, trim, 4);
        mesh.pole(q, 1, 0.18, 0.24, 0, dark, 4);
      }
    }
  }
  // The tower sits at the eastern end of the enclosure.
  const tx = 2.34;
  for (const [z, r, h] of [
    [0.27, 1.65, 0.41],
    [4.25, 1.54, 0.14],
    [8, 1.54, 0.16],
    [8.38, 1.61, 0.19],
    [8.57, 1.72, 0.11],
    [11.88, 1.55, 0.17],
    [12.05, 1.75, 0.16],
  ]) {
    mesh.box(p(tx - r, 0), p(tx + r, 0), 2 * r, z, h, trim);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      dx = Math.cos(a),
      dy = Math.sin(a);
    const face = (u: number, v: number) => p(tx + dx * u - dy * v, dy * u + dx * v);
    const at = (u: number, v: number, z: number): [number, number, number] => [...face(u, v), z];
    const light = [0.82, 0.65, 1, 0.87][i];
    mesh.wall(face(-1.46, 1.46), face(1.46, 1.46), 0.35, 12.17, '#fff', light, 'stone', 1, 4.5);
    mesh.wall(face(-0.94, 1.48), face(0.94, 1.48), 9.37, 11.25, '#fff', 1, 'dial');
    mesh.wall(face(-0.16, 1.48), face(0.16, 1.48), 6.1, 6.65, '#584239');
    mesh.quad(
      at(-1.88, 1.88, 12.2),
      at(1.88, 1.88, 12.2),
      at(1.21, 1.21, 12.97),
      at(-1.21, 1.21, 12.97),
      '#807875',
      light,
    );
    mesh.quad(at(-1.21, 1.21, 12.97), at(1.21, 1.21, 12.97), at(0, 0, 14.85), at(0, 0, 14.85), '#948a84', light);
    mesh.wall(face(-0.51, 1.22), face(0.51, 1.22), 12.96, 13.33, '#2c2528');
    mesh.box(face(-0.59, 1.22), face(0.59, 1.22), 0.56, 13.33, 0.072, dark);
  }
  mesh.pole(p(tx, 0), 14.8, 0.33, 0.09, 0.028, '#cd9137');
  // Muvakkithane with stone gables, window surrounds and mullions.
  const room = (u: number, v: number) => p(-1.71 + u, v);
  mesh.wall(room(-2.63, -0.77), room(-2.63, 0.77), 0.27, 3.58, dark);
  mesh.wall(room(-2.66, -0.59), room(-2.66, 0.59), 0.27, 3.36, '#54372a');
  mesh.box(room(-2.72, -2.28), room(-2.72, 2.28), 0.31, 4.12, 0.24, trim);
  for (const side of [-1, 1]) {
    const v = side * 2.12;
    mesh.wall(room(-2.59, v), room(2.59, v), 0.25, 4.4, '#fff', 0.95, 'stone', 2, 1.5);
    mesh.wall(room(side * 2.59, -2.12), room(side * 2.59, 2.12), 0.25, 4.4, '#fff', 0.73, 'stone', 2, 1.5);
    mesh.box(room(-2.7, v), room(2.7, v), 0.34, 4.12, 0.21, trim);
    const end = (u: number, z: number): [number, number, number] => [...room(u, v), z];
    mesh.quad(end(-2.59, 4.31), end(2.59, 4.31), end(0, 6.08), end(0, 6.08), '#dac6aa');
    mesh.quad(
      [...room(side * 2.79, -2.3), 4.31],
      [...room(side * 2.79, 2.3), 4.31],
      [...room(0, 2.3), 6.1],
      [...room(0, -2.3), 6.1],
      '#7f7570',
      side > 0 ? 1 : 0.74,
    );
    mesh.wall(room(-0.92, v * 1.01), room(0.92, v * 1.01), 0.85, 3.65, dark);
    mesh.wall(room(-0.73, v * 1.02), room(0.73, v * 1.02), 1, 3.48, '#364049');
    for (let i = -1; i <= 1; i++)
      mesh.wall(room(i * 0.4 - 0.03, v * 1.03), room(i * 0.4 + 0.03, v * 1.03), 1, 3.48, trim);
    for (let j = 1; j < 6; j++)
      mesh.wall(room(-0.73, v * 1.03), room(0.73, v * 1.03), 1 + j * 0.4, 1.05 + j * 0.4, trim);
  }
}
