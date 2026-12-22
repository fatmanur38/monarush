import * as T from 'three';
import {
  Shape,
  purple,
  white,
  navy,
  cyan,
  yellow,
  violet,
  type Sparks,
} from './visuals.ts';
import { halfWidth, standard } from '../track.ts';

function brand() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#100D20';
  c.fillRect(0, 0, 1024, 128);
  c.font = 'italic 900 102px Arial';
  c.textAlign = 'center';
  c.fillStyle = '#35E7FF';
  c.fillText('MONARUSH', 512, 104);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const logo = new T.Mesh(
    new T.PlaneGeometry(3.95, 0.58),
    new T.MeshBasicMaterial({ map }),
  );
  logo.rotation.x = Math.PI / 2;
  logo.position.set(-2.6, -0.29, 4.7);
  return logo;
}

export function arches({ gates } = standard) {
  const root = new T.Group();
  const beams = gates.map((p, i) => {
    const start = i === 0,
      finish = i === gates.length - 1;
    const color = finish ? yellow : purple;
    const shape = new Shape();
    for (const side of [-1, 1]) {
      const x = side * (halfWidth + 0.18);
      shape.box(navy, x, 0, 2.35, 0.45, 0.48, 4.7);
      shape.box(color, x, -0.253, 2.38, 0.38, 0.042, 4.74);
      shape.box(cyan, x - side * 0.16, -0.28, 2.38, 0.068, 0.032, 4.7);
      for (let j = 0; j < 3; j++) {
        shape.box(
          white,
          x,
          -0.285,
          0.63 + j * 0.43,
          0.29,
          0.04,
          0.13,
          0,
          side * 0.45,
        );
        shape.box(
          j === 0 ? white : cyan,
          side * 0.52,
          -6 - j * 1.7,
          0.067,
          1.22,
          0.3,
          0.034,
          -side * 0.49,
        );
      }
    }
    shape.box(navy, 0, 0, 4.7, 10.84, 0.55, 0.76);
    shape.box(color, 0, -0.29, 5.04, 10.84, 0.04, 0.09);
    shape.box(cyan, 0, -0.29, 4.36, 10.84, 0.04, 0.084);
    if (start || finish) {
      for (let j = 0; j < 40; j++) {
        const shade = (j + Math.floor(j / 20)) % 2 ? white : navy;
        const x = (j % 20) * 0.5 - 4.75;
        shape.box(shade, x, Math.floor(j / 20) * 0.5, 0.053, 0.5, 0.5, 0.045);
        if (finish)
          shape.box(
            shade,
            x,
            -0.292,
            4.555 + Math.floor(j / 20) * 0.29,
            0.5,
            0.03,
            0.29,
          );
      }
    } else {
      shape.box(color, 0, 0, 0.05, 2 * halfWidth, 0.18, 0.04);
      for (const side of [-1, 1])
        for (let j = 0; j < 4; j++)
          shape.box(
            j === 3 ? white : color,
            side * (4.45 - j * 0.85),
            -0.295,
            4.7,
            0.54,
            0.05,
            0.48,
            0,
            -side * 0.4,
          );
    }
    const mesh = shape.mesh();
    if (start) {
      const left = brand(),
        right = left.clone();
      right.position.x = 2.6;
      mesh.add(left, right);
    }
    mesh.position.set(p.x - gates[0].x, p.y - gates[0].y, 0);
    mesh.rotation.z = -p.heading;
    root.add(mesh);
    return mesh;
  });
  function update(next: number, frame: number) {
    beams.forEach((beam, i) => {
      beam.visible = i >= next - 1;
      beam.material.color.setScalar(
        i === next
          ? 1.25 + 0.2 * Math.sin(frame * 0.006)
          : i < next
            ? 0.34
            : 0.81,
      );
    });
  }
  function celebrate(pool: Sparks) {
    const last = beams.at(-1)!;
    for (const side of [-1, 1]) {
      const p = new T.Vector3(side * 3.5, 1.2, 1.6)
        .applyQuaternion(last.quaternion)
        .add(last.position);
      pool.burst(
        p.x,
        p.y,
        p.z,
        [cyan, violet, white, yellow],
        30,
        3.8,
        0.14,
        11,
        (last.position.x - p.x) * 0.75,
        (last.position.y - p.y) * 0.75,
      );
    }
  }
  return { root, update, celebrate };
}
