import * as T from 'three';
import type { MercatorCoordinate } from 'maplibre-gl';

// One draw call for all four cars. Store particles in map space so the
// trail stays behind when the chase camera turns or follows another lane.
const capacity = 192;
type Location = Pick<MercatorCoordinate, 'x' | 'y'>;
type Puff = {
  x: number;
  y: number;
  born: number;
  dx: number;
  dy: number;
  seed: number;
  power: number;
  lifetime: number;
};
export class Exhaust {
  private particles: Puff[] = [];
  private last = new WeakMap<
    T.Object3D,
    { time: number; x: number; y: number; speed: number }
  >();
  private data = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  );
  private variation = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 2),
    2,
  );
  readonly mesh = new T.Mesh(
    new T.InstancedBufferGeometry(),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
 attribute vec4 puff;
 attribute vec2 variation;
 varying vec2 coord;
 varying float opacity;
 void main(){
   float age=puff.w;
   float angle=variation.x+age*1.5;
   coord=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xy*2.;
   opacity=variation.y*pow(1.-age,2.25);
   vec4 center=modelViewMatrix*vec4(puff.xyz,1.);
   center.xy+=position.xy*(.28+sqrt(age)*(.94+.35*sin(variation.x))+age*.92);
   gl_Position=projectionMatrix*center;
 }`,
      fragmentShader: `
 varying vec2 coord;
 varying float opacity;
 void main(){
   float r=length(coord);
   float w=sin(coord.x*11.+cos(coord.y*7.))*cos(coord.y*9.);
   float density=1.-smoothstep(.07,.92,r+.13*w);
   gl_FragColor=vec4(.035,.033,.031,density*opacity);
 }`,
    }),
  );
  constructor() {
    const quad = new T.PlaneGeometry();
    const g = this.mesh.geometry;
    g.setIndex(quad.index);
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('puff', this.data);
    g.setAttribute('variation', this.variation);
    this.mesh.name = 'Linea exhaust';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  emit(
    car: T.Object3D,
    at: Location,
    scale: number,
    heading: number,
    speed: number,
    now: number,
  ) {
    if (Math.abs(speed) < 0.45) {
      this.last.delete(car);
      return;
    }
    const s = Math.sin(heading),
      c = Math.cos(heading);
    const x = at.x + scale * (-0.47 * c - 2.28 * s),
      y = at.y - scale * (0.47 * s - 2.28 * c);
    const prev = this.last.get(car);
    const dt = prev ? now - prev.time : 0;
    const distance = prev ? Math.hypot(x - prev.x, y - prev.y) / scale : 0;
    if (prev && dt < 32 && distance < 0.21) return;
    const power = Math.min(
      0.63,
      0.34 +
        Math.abs(speed) * 0.009 +
        Math.max(0, Math.abs(speed) - (prev?.speed ?? 0)) * 0.17,
    );
    const n =
      prev && dt < 250 && distance < 12
        ? Math.min(6, Math.ceil(distance / 0.24) || 1)
        : 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      this.particles.push({
        x: x + ((prev?.x ?? x) - x) * t,
        y: y + ((prev?.y ?? y) - y) * t,
        born: now - dt * t,
        dx: -s * 1.4 + (Math.random() - 0.5) * 1.32,
        dy: -c * 1.4 + (Math.random() - 0.5) * 1.32,
        seed: Math.random() * 6.28,
        power:
          power * (0.69 + 0.31 * Math.sin(now * 0.022) + 0.16 * Math.random()),
        lifetime: Math.min(1050, 6300 / (Math.abs(speed) + 2)),
      });
    }
    this.last.set(car, { time: now, x, y, speed: Math.abs(speed) });
    if (this.particles.length > capacity)
      this.particles.splice(0, this.particles.length - capacity);
  }
  update(origin: Location, scale: number, now: number) {
    let count = 0;
    for (const p of this.particles) {
      const age = (now - p.born) / p.lifetime;
      if (age >= 1) continue;
      this.particles[count] = p;
      this.data.setXYZW(
        count,
        (p.x - origin.x) / scale + p.dx * age,
        (origin.y - p.y) / scale + p.dy * age,
        0.175 + (0.66 + 0.27 * Math.sin(p.seed)) * age,
        age,
      );
      this.variation.setXY(count++, p.seed, p.power);
    }
    this.particles.length = count;
    this.mesh.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
    if (count) this.data.needsUpdate = this.variation.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
