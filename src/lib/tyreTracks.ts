import * as THREE from 'three';
import type { MercatorCoordinate } from 'maplibre-gl';

const LIMIT = 96;
const LIFETIME = 3600;
const VERTICES = 12; // two triangles per rear tyre
interface Sample {
  x: number;
  y: number;
  sin: number;
  cos: number;
  time: number;
  start: boolean;
}

/** One dynamic mesh in the same moving metre frame as the car. Store
 * samples in mercator coordinates so the rubber stays fixed to the street. */
export class TyreTracks {
  private samples: Sample[] = [];
  private start = true;
  private positions = new THREE.BufferAttribute(new Float32Array(LIMIT * VERTICES * 3), 3);
  private colours = new THREE.BufferAttribute(new Float32Array(LIMIT * VERTICES * 4), 4);
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }));

  constructor() {
    this.mesh.geometry.setAttribute('position', this.positions);
    this.mesh.geometry.setAttribute('color', this.colours);
    this.mesh.frustumCulled = false;
  }

  update(mc: MercatorCoordinate, scale: number, heading: number, sliding: boolean, now: number) {
    const points = this.samples;
    while (points.length && now - points[0].time > LIFETIME) points.shift();
    const prev = points.at(-1);
    if (!sliding) this.start = true;
    else if (this.start || !prev || Math.hypot(mc.x - prev.x, mc.y - prev.y) > 0.22 * scale) {
      points.push({ x: mc.x, y: mc.y, sin: Math.sin(heading), cos: Math.cos(heading), time: now, start: this.start });
      if (points.length > LIMIT) points.shift();
      this.start = false;
    }

    this.mesh.visible = points.length >= 2;
    if (!this.mesh.visible) return;
    let count = 0;
    const vertex = (p: Sample, x: number) => {
      this.positions.setXYZ(count, (p.x - mc.x) / scale + x * p.cos - 1.3 * p.sin,
        (mc.y - p.y) / scale - x * p.sin - 1.3 * p.cos, 0.025);
      this.colours.setXYZW(count++, 0.01, 0.01, 0.012, 0.72 * (1 - (now - p.time) / LIFETIME));
    };
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (b.start) continue;
      for (const centre of [-0.785, 0.785]) {
        const l = centre - 0.11, r = centre + 0.11;
        vertex(a, l); vertex(a, r); vertex(b, l);
        vertex(b, l); vertex(a, r); vertex(b, r);
      }
    }
    this.mesh.geometry.setDrawRange(0, count);
    this.positions.needsUpdate = this.colours.needsUpdate = true;
  }
}
