import type { Kit } from '../adapter';
import * as T from 'three';
import { MercatorCoordinate, type CustomLayerInterface } from 'maplibre-gl';
import { boxes, gates, halfWidth, pose, type Pos } from '../track';

export function course(kit: Kit): CustomLayerInterface {
  const scene = new T.Scene(),
    camera = new T.Camera();
  const cube = new T.BoxGeometry();
  const materials = new Map<number, T.MeshBasicMaterial>();
  function group(p: Pos) {
    const g = new T.Group();
    g.position.set(p.x - gates[0].x, p.y - gates[0].y, 0);
    g.rotation.z = -p.heading;
    scene.add(g);
    return g;
  }
  function block(
    g: T.Group,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
  ) {
    if (!materials.has(color))
      materials.set(color, new T.MeshBasicMaterial({ color }));
    const m = new T.Mesh(cube, materials.get(color));
    m.position.set(x, y, z);
    m.scale.set(w, d, h);
    g.add(m);
    return m;
  }
  const white = 0xffffff,
    violet = 0x733aff,
    orange = 0xff641d;
  gates.forEach((p, i) => {
    const g = group(p),
      line = !i || i === gates.length - 1,
      c = line ? orange : violet;
    for (const sign of [-1, 1]) {
      block(g, c, sign * halfWidth, 0, 2.4, 0.36, 0.45, 4.8);
      block(g, white, sign * (halfWidth - 0.11), -0.24, 2.4, 0.08, 0.02, 4.7);
      for (let j = 0; j < 3; j++)
        block(g, c, sign * 0.53, -8 - j * 2, 0.07, 1.36, 0.4, 0.04).rotation.z =
          -sign * 0.54;
    }
    block(g, c, 0, 0, 4.8, 2 * halfWidth + 0.35, 0.5, 0.55);
    block(g, white, 0, -0.27, 4.62, 2 * halfWidth + 0.2, 0.03, 0.07);
    if (line)
      for (let j = 0; j < 40; j++)
        block(
          g,
          (j + Math.floor(j / 20)) % 2 ? white : 0x101022,
          (j % 20) * 0.5 - 4.75,
          Math.floor(j / 20) * 0.5,
          0.06,
          0.5,
          0.5,
          0.04,
        );
    else block(g, c, 0, 0, 0.06, 2 * halfWidth, 0.18, 0.05);
  });
  // Batch the static gate pieces by colour. Only the crates and traps change.
  const batches: T.InstancedMesh[] = [];
  scene.updateMatrixWorld(true);
  for (const material of materials.values()) {
    const pieces: T.Matrix4[] = [];
    scene.traverse((node) => {
      if (node instanceof T.Mesh && node.material === material)
        pieces.push(node.matrixWorld);
    });
    const batch = new T.InstancedMesh(cube, material, pieces.length);
    pieces.forEach((matrix, index) => batch.setMatrixAt(index, matrix));
    batches.push(batch);
  }
  scene.clear();
  scene.add(...batches);
  const crates = boxes.map((p) => {
    const g = group(p);
    block(g, 0x4215ba, 0, 0, 0, 1.25, 1.25, 1.25);
    for (const sign of [-1, 1]) {
      for (const z of [-0.6, 0.6]) block(g, orange, 0, 0, z, 1.33, 1.33, 0.12);
      for (const [w, h] of [
        [0.8, 0.2],
        [0.2, 0.8],
      ]) {
        block(g, white, 0, 0.64 * sign, 0, w, 0.06, h);
        block(g, white, 0.64 * sign, 0, 0, 0.06, w, h);
      }
    }
    return g;
  });
  const hazards: T.Group[] = [];
  function animate() {
    const now = Date.now();
    crates.forEach((g, i) => {
      g.visible = kit.available[i] <= now;
      g.rotation.z = now * 0.002 + i;
      g.position.z = 1.32 + 0.19 * Math.sin(now * 0.004 + i);
    });
    kit.traps.forEach((t, i) => {
      if (!hazards[i]) {
        const g = group(t);
        if (t.kind === 'Mayın') {
          block(g, 0x272243, 0, 0, 0.22, 1.6, 1.6, 0.4).rotation.z = 0.785;
          block(g, 0xff2255, 0, 0, 0.48, 0.72, 0.72, 0.18);
          for (let j = 0; j < 4; j++)
            block(g, 0xff2255, 0, 0, 0.14, 2.4, 0.15, 0.1).rotation.z =
              j * 0.785;
        } else if (t.kind === 'Buz') {
          block(g, 0x19ceff, 0, 0, 0.09, 2, 3, 0.1);
          for (let j = -1; j <= 1; j++)
            block(g, white, 0, j, 0.16, 1.8, 0.15, 0.03).rotation.z = 0.42;
        } else {
          block(g, 0x281638, 0, 0, 0.65, 2, 0.38, 1.3);
          for (let j = -1; j <= 1; j++)
            block(
              g,
              orange,
              j * 0.57,
              -0.22,
              0.65,
              0.29,
              0.1,
              1.27,
            ).rotation.y = 0.32;
        }
        hazards.push(g);
      }
      hazards[i].visible = t.active;
    });
  }
  const origin = MercatorCoordinate.fromLngLat(pose(gates[0])),
    scale = origin.meterInMercatorCoordinateUnits();
  const model = new T.Matrix4()
    .makeTranslation(origin.x, origin.y, 0)
    .scale(new T.Vector3(scale, -scale, scale));
  let renderer: T.WebGLRenderer;
  return {
    id: 'sivas',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, context) {
      renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context });
      renderer.autoClear = false;
    },
    render(_, args) {
      animate();
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(model);
      renderer.resetState();
      renderer.render(scene, camera);
    },
    onRemove() {
      batches.forEach((batch) => batch.dispose());
      cube.dispose();
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
