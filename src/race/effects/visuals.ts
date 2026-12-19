import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const purple = 0x836ef9,
  violet = 0xa78bfa,
  cyan = 0x35e7ff,
  yellow = 0xffd447,
  red = 0xff475f,
  navy = 0x100d20,
  white = 0xf3fcff;

// Bake coloured pieces into a single unlit mesh per independently moving part.
export class Shape {
  private parts: T.BufferGeometry[] = [];
  add(
    g: T.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    const part = g.index ? g.toNonIndexed() : g;
    if (part !== g) g.dispose();
    part.deleteAttribute('uv');
    part.deleteAttribute('normal');
    part.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const c = new T.Color(color);
    const colors = new T.BufferAttribute(
      new Float32Array(part.attributes.position.count * 3),
      3,
    );
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, c.r, c.g, c.b);
    part.setAttribute('color', colors);
    this.parts.push(part);
    return this;
  }
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    rz = 0,
    ry = 0,
  ) {
    return this.add(new T.BoxGeometry(w, d, h), color, x, y, z, rz, ry);
  }
  ring(
    color: number,
    r: number,
    width: number,
    z: number,
    start = 0,
    length = 2 * Math.PI,
  ) {
    return this.add(
      new T.RingGeometry(r - width, r, 32, 1, start, length),
      color,
      0,
      0,
      z,
    );
  }
  mesh() {
    const geometry = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    return new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ vertexColors: true }),
    );
  }
}

export function release(root: T.Object3D) {
  const resources = new Set<{ dispose: () => void }>();
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (o instanceof T.InstancedMesh) resources.add(o);
      resources.add(o.geometry);
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
    }
  });
  resources.forEach((r) => r.dispose());
  root.clear();
}

export class Sparks {
  readonly mesh = new T.InstancedMesh(
    new T.OctahedronGeometry(),
    new T.MeshBasicMaterial(),
    128,
  );
  private pool = Array.from({ length: this.mesh.instanceMatrix.count }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    color: new T.Color(),
    life: 0,
    duration: 0,
    size: 0,
    gravity: 0,
  }));
  private active = false;
  private cursor = 0;
  private stamp = new T.Object3D();
  private slow = 0;
  constructor() {
    this.mesh.visible = false;
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  burst(
    x: number,
    y: number,
    z: number,
    colors: number[],
    count: number,
    force = 3,
    size = 0.12,
    gravity = 9,
    dx = 0,
    dy = 0,
  ) {
    this.active = true;
    const total = this.slow > 8 ? Math.ceil(count * 0.45) : count;
    for (let i = 0; i < total; i++) {
      const p = this.pool[this.cursor++ % this.pool.length];
      const a = Math.random() * Math.PI * 2,
        r = force * (0.3 + Math.random() * 0.7);
      p.p.set(x, y, z);
      p.v.set(
        dx + r * Math.cos(a),
        dy + r * Math.sin(a),
        force * (0.4 + Math.random()),
      );
      p.life = p.duration =
        (0.36 + Math.random() * 0.32) * (gravity === 0 ? 1.4 : 1);
      p.color.set(colors[i % colors.length]);
      p.size = size;
      p.gravity = gravity;
    }
  }
  update(delta: number) {
    this.slow = T.MathUtils.clamp(this.slow + (delta > 0.034 ? 2 : -1), 0, 30);
    if (!this.active) return;
    const dt = Math.min(0.05, delta);
    let n = 0;
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      if (delta > 0.75 || (p.life -= dt) <= 0) {
        p.life = 0;
        continue;
      }
      p.v.z -= p.gravity * dt;
      p.p.addScaledVector(p.v, dt);
      if (p.p.z < 0.03) {
        p.life = 0;
        continue;
      }
      const s = (p.size * p.life) / p.duration;
      const o = this.stamp;
      o.position.copy(p.p);
      o.rotation.set(p.life * 7, n, p.life * 10);
      o.scale.set(s, s * 0.55, s * 1.65);
      o.updateMatrix();
      this.mesh.setMatrixAt(n, o.matrix);
      this.mesh.setColorAt(n++, p.color);
    }
    this.active = this.mesh.visible = n > 0;
    this.mesh.count = n;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }
}
