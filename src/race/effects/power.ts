import * as T from 'three';
import type { Kit } from '../adapter';
import type { Source } from './feed';
import { cyan, purple, white, type Sparks } from './visuals.ts';

const energy = [cyan, purple, white];
function shell() {
  const geometry = new T.IcosahedronGeometry(1, 3);
  const n = geometry.attributes.position.count;
  const corners = new T.BufferAttribute(new Float32Array(n * 3), 3);
  for (let i = 0; i < n; i++)
    corners.setXYZ(i, +(i % 3 === 0), +(i % 3 === 1), +(i % 3 === 2));
  geometry.setAttribute('corner', corners);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      strength: { value: 0 },
      flash: { value: 0 },
      eye: { value: new T.Vector3() },
    },
    vertexShader: `
    attribute vec3 corner;
    varying vec3 bary;
    varying vec3 point;
    void main(){
      bary=corner;
      point=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 bary;
    varying vec3 point;
    uniform float strength,flash;
    uniform vec3 eye;
    void main(){
      vec3 width=fwidth(bary);
      vec3 edge=smoothstep(vec3(0.),width*1.15,bary);
      float grid=1.-min(edge.x,min(edge.y,edge.z));
      float rim=pow(1.-clamp(dot(normalize(point),normalize(eye-point)),0.,1.),2.);
      vec3 color=mix(vec3(.51,.43,.98),vec3(.21,.91,1.),smoothstep(-.55,.85,point.z+rim));
      gl_FragColor=vec4(mix(color,vec3(1.),flash),strength*(.038+.095*grid+.56*rim+.22*flash));
    }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.position.z = 0.79;
  mesh.scale.set(1.45, 2.88, 1.22);
  return mesh;
}
function jet(color: number, r: number, length: number, opacity: number) {
  const mesh = new T.Mesh(
    new T.ConeGeometry(r, length, 10),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  mesh.rotation.x = Math.PI;
  mesh.position.y = -length / 2;
  return mesh;
}

export function power() {
  const root = new T.Group(),
    flame = new T.Group(),
    shield = shell();
  flame.add(
    jet(purple, 0.245, 1.78, 0.56),
    jet(cyan, 0.16, 1.19, 0.86),
    jet(white, 0.088, 0.7, 0.92),
  );
  root.add(flame, shield);
  const tail = new T.Vector3();
  let heat = 0,
    charge = 0,
    flash = 0,
    boosting = false,
    lastTrail = 0;
  function absorb() {
    flash = 1;
    charge = 1;
  }
  function update(
    source: Source,
    state: Pick<ReturnType<Kit['read']>, 'boost' | 'shield'>,
    at: T.Vector3,
    eye: T.Vector3,
    pool: Sparks,
    now: number,
    delta: number,
  ) {
    const dt = Math.min(0.05, delta);
    if (delta > 0.75) {
      flash = 0;
      heat = 0;
      charge = 0;
    }
    const { heading, speed } = source.driver;
    root.position.copy(at);
    root.rotation.z = -heading;
    if (source.vehicle() === 'linea') flame.position.set(-0.47, -2.28, 0.19);
    else if (source.vehicle() === 'corolla') flame.position.set(.48,-2.19,.29);
    else flame.position.set(0.461, -2.122, 0.207);
    heat = state.boost ? 1 : Math.max(0, heat - 4.8 * dt);
    flame.visible = heat > 0;
    if (flame.visible) {
      const size = heat * (1 + 0.09 * Math.cos(now * 0.052));
      flame.scale.set(heat, size, heat * 0.84);
      if (state.boost && (!boosting || now - lastTrail > 40)) {
        lastTrail = now;
        tail.copy(flame.position).applyQuaternion(root.quaternion).add(at);
        const drift = speed < 0 ? 3 : -4;
        pool.burst(
          tail.x,
          tail.y,
          tail.z,
          energy,
          boosting ? 2 : 14,
          boosting ? 0.67 : 2.2,
          boosting ? 0.07 : 0.14,
          4,
          drift * Math.sin(heading),
          drift * Math.cos(heading),
        );
      }
    }
    boosting = state.boost;
    charge = state.shield ? 1 : Math.max(0, charge - 2.7 * dt);
    flash = Math.max(0, flash - 4 * dt);
    shield.visible = charge > 0;
    if (shield.visible) {
      const u = shield.material.uniforms;
      u.strength.value = charge;
      u.flash.value = flash;
      shield.updateWorldMatrix(true, false);
      shield.worldToLocal(u.eye.value.copy(eye));
    }
  }
  return { root, update, absorb, shellVisible: () => charge > 0 };
}
