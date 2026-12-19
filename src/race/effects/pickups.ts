import * as T from 'three';
import {
  Shape,
  cyan,
  white,
  purple,
  navy,
  violet,
  type Sparks,
} from './visuals.ts';

export function pickup() {
  const shape = new Shape();
  shape.box(navy, 0, 0, 0, 1.31, 1.31, 1.31);
  for (const s of [-1, 1]) {
    shape.box(purple, 0, 0, s * 0.62, 1.41, 1.41, 0.13);
    for (const j of [-1, 1]) {
      shape.box(cyan, s * 0.64, j * 0.64, 0, 0.115, 0.115, 1.29);
      shape.box(white, s * 0.64, j * 0.64, 0.68, 0.17, 0.17, 0.035);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const face = (
      c: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      angle = 0,
    ) =>
      shape.box(
        c,
        x * Math.cos(a) - y * Math.sin(a),
        x * Math.sin(a) + y * Math.cos(a),
        z,
        w,
        0.035,
        h,
        a,
        angle,
      );
    face(0x4924b3, 0, -0.657, 0, 1.14, 1.08);
    face(purple, 0, -0.679, 0, 0.74, 0.74, 0.785);
    face(white, 0.064, -0.71, 0.17, 0.245, 0.55, 0.56);
    face(cyan, -0.065, -0.71, -0.17, 0.24, 0.53, 0.56);
    face(white, 0, -0.734, 0, 0.49, 0.124);
  }
  const gem = shape.mesh();
  const halo = new Shape()
    .ring(cyan, 1.04, 0.044, 0.06)
    .ring(violet, 0.88, 0.085, 0.062, 0, 4.3)
    .mesh();
  const group = new T.Group();
  group.add(gem, halo);
  let available: boolean | undefined;
  let born = 0;
  function update(
    now: number,
    readyAt: number,
    index: number,
    particles: Sparks,
  ) {
    const ready = readyAt <= now;
    if (ready !== available) {
      if (available === true)
        particles.burst(
          group.position.x,
          group.position.y,
          gem.position.z,
          [purple, cyan, white],
          22,
        );
      born = available === undefined ? now - 500 : now;
      available = group.visible = ready;
    }
    if (!ready) return;
    const phase = now * 0.001 + index * 2;
    const scale = Math.min(1, (now - born) / 380);
    group.scale.setScalar(1 - (1 - scale) ** 3);
    gem.rotation.z = phase * 1.25;
    gem.position.z = 1.29 + 0.16 * Math.sin(phase * 3);
    halo.rotation.z = -phase;
  }
  return { group, update };
}
