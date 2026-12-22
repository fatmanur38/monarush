import * as THREE from 'three';
import type { XY } from './district';

type XYZ = [number, number, number];
const colors = new Map<string, THREE.Color>();
function rgb(value: string) {
  let c = colors.get(value);
  if (!c) {
    c = new THREE.Color(value);
    colors.set(value, c);
  }
  return c;
}

class Buffer {
  position: number[] = [];
  color: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  vertex([x, y, z]: XYZ, c: string, light: number, u: number, v: number) {
    this.position.push(x, y, z);
    const { r, g, b } = rgb(c);
    this.color.push(r * light, g * light, b * light);
    this.uv.push(u, v);
  }
}

/** Batch static geometry by finish. Coordinates are in the district's local
 * east/north/up frame. Faces use baked directional shading. */
export class StreetMesh {
  buffers = new Map<string, Buffer>();
  /** Footprints of everything drawn at bumper height, for Obstacles. */
  solids: XY[][] = [];

  private solid(z: number, h: number, ring: () => XY[]) {
    if (z < 1.2 && z + h > 0.28) this.solids.push(ring());
  }

  private get(name: string) {
    let b = this.buffers.get(name);
    if (!b) {
      b = new Buffer();
      this.buffers.set(name, b);
    }
    return b;
  }

  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: string, light = 1, mat = 'plain', u = 1, v = 1) {
    const buf = this.get(mat);
    const i = buf.position.length / 3;
    buf.vertex(a, color, light, 0, 0);
    buf.vertex(b, color, light, u, 0);
    buf.vertex(c, color, light, u, v);
    buf.vertex(d, color, light, 0, v);
    buf.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // Horizontal strip. Signed offset is measured to the left of travel.
  strip(a: XY, b: XY, width: number, z: number, color: string, offset = 0, mat = 'plain', repeat = 4) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const nx = -dy / len,
      ny = dx / len;
    const l = offset + width / 2,
      r = offset - width / 2;
    this.quad(
      [a[0] + nx * r, a[1] + ny * r, z],
      [b[0] + nx * r, b[1] + ny * r, z],
      [b[0] + nx * l, b[1] + ny * l, z],
      [a[0] + nx * l, a[1] + ny * l, z],
      color,
      1,
      mat,
      len / repeat,
      width / repeat,
    );
  }

  wall(a: XY, b: XY, low: number, high: number, color: string, light = 1, mat = 'plain', u = 1, v = 1) {
    this.quad([...a, low], [...b, low], [...b, high], [...a, high], color, light, mat, u, v);
  }

  sign(a: XY, b: XY, low: number, high: number, index: number) {
    const uv = this.get('signs').uv;
    const before = uv.length;
    this.wall(a, b, low, high, '#fff', 1, 'signs');
    for (let j = before; j < uv.length; j += 2) {
      uv[j] = ((index % 8) + 0.01 + uv[j] * 0.98) / 8;
      uv[j + 1] = 1 - (Math.floor(index / 8) + 0.94 - uv[j + 1] * 0.88) / 64;
    }
  }

  box(a: XY, b: XY, width: number, z: number, h: number, color: string) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy);
    if (l < 0.001) return;
    const x = ((-dy / l) * width) / 2,
      y = ((dx / l) * width) / 2;
    const p: XY[] = [
      [a[0] + x, a[1] + y],
      [b[0] + x, b[1] + y],
      [b[0] - x, b[1] - y],
      [a[0] - x, a[1] - y],
    ];
    this.solid(z, h, () => p);
    for (let i = 0; i < 4; i++) this.wall(p[i], p[(i + 1) % 4], z, z + h, color, [0.82, 0.63, 0.56, 0.73][i]);
    this.strip(a, b, width, z + h, color);
  }

  polygon(ring: XY[], z: number, color: string, mat = 'plain') {
    const buf = this.get(mat);
    const i = buf.position.length / 3;
    const triangles = THREE.ShapeUtils.triangulateShape(
      ring.map((p) => new THREE.Vector2(...p)),
      [],
    );
    for (const p of ring) buf.vertex([...p, z], color, 1, p[0] / 4, p[1] / 4);
    for (const [a, b, c] of triangles) buf.index.push(i + a, i + b, i + c);
  }

  pole([x, y]: XY, z: number, h: number, r: number, top: number, color: string, n = 6) {
    this.solid(z, h, () => {
      const size = Math.max(r, top);
      return Array.from({ length: 8 }, (_, j): XY => {
        const a = (j * Math.PI) / 4;
        return [x + size * Math.cos(a), y + size * Math.sin(a)];
      });
    });
    const buf = this.get('plain');
    const i = buf.position.length / 3;
    for (let j = 0; j <= n; j++) {
      const a = (j * 2 * Math.PI) / n,
        dx = Math.cos(a),
        dy = Math.sin(a),
        s = 0.69 - 0.21 * dx - 0.19 * dy;
      buf.vertex([x + dx * r, y + dy * r, z], color, s, 0, 0);
      buf.vertex([x + dx * top, y + dy * top, z + h], color, s, 1, 1);
      const k = i + j * 2;
      if (j) buf.index.push(k - 2, k - 1, k, k, k - 1, k + 1);
      if (j > 1) buf.index.push(i + 1, k - 1, k + 1);
    }
  }

  // A low-poly ellipsoid for foliage, with lighter outer leaves.
  crown([x, y]: XY, z: number, r: number, h: number, color: string) {
    const b = this.get('plain');
    const i = b.position.length / 3;
    b.vertex([x, y, z - h], color, 0.27, 0, 0);
    b.vertex([x, y, z + h], color, 1.37, 0, 0);
    for (let j = 0; j < 7; j++) {
      const a = (j * 2 * Math.PI) / 7,
        dx = Math.cos(a),
        dy = Math.sin(a);
      const k = i + j + 2,
        l = i + 2 + ((j + 1) % 7);
      b.vertex(
        [x + dx * r, y + dy * r, z + r * (j % 2 ? 0.16 : -0.16)],
        color,
        0.76 - 0.22 * dx - 0.24 * dy,
        0,
        0,
      );
      b.index.push(i, k, l, i + 1, l, k);
    }
  }

  build(materials: Record<string, THREE.Material>) {
    const group = new THREE.Group();
    for (const [name, b] of this.buffers) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
      geom.setAttribute('color', new THREE.Float32BufferAttribute(b.color, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geom.setIndex(b.index);
      group.add(new THREE.Mesh(geom, materials[name]));
    }
    return group;
  }
}
