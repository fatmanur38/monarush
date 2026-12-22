import * as T from 'three';
import type { Course } from '../track.ts';

const STEP = 9; // metres between arrows
const AHEAD = 260;

/** Arrows painted on the road, from the last gate to a little past the next. */
export function roadGuide({ at, marks, gates }: Course) {
  const shape = new T.Shape();
  shape.moveTo(-1.1, -0.9);
  shape.lineTo(0, 0.5);
  shape.lineTo(1.1, -0.9);
  shape.lineTo(1.1, 0);
  shape.lineTo(0, 1.4);
  shape.lineTo(-1.1, 0);
  const mesh = new T.InstancedMesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({ color: '#35E7FF', transparent: true, opacity: 0.62, depthWrite: false, side: T.DoubleSide }),
    Math.ceil(AHEAD / STEP) + 4,
  );
  mesh.frustumCulled = false;
  const place = new T.Object3D();
  let shown = 0;
  function update(next: number) {
    if (next === shown) return;
    shown = next;
    const from = marks[Math.max(0, Math.min(next, marks.length) - 1)];
    const end = Math.min(marks.at(-1)!, from + AHEAD);
    let n = 0;
    for (let d = from + STEP; d < end && n < mesh.instanceMatrix.count; d += STEP) {
      const p = at(d);
      place.position.set(p.x - gates[0].x, p.y - gates[0].y, 0.07);
      place.rotation.z = -p.heading;
      place.updateMatrix();
      mesh.setMatrixAt(n++, place.matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(1);
  return { mesh, update };
}
