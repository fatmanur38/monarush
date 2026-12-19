import * as T from 'three';
import { MercatorCoordinate, type CustomLayerInterface } from 'maplibre-gl';
import { gates, pose, type Pos } from '../track';

export function course(): CustomLayerInterface {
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
      block(g, c, sign * 3.65, 0, 2.4, 0.36, 0.45, 4.8);
      block(g, white, sign * 3.54, -0.24, 2.4, 0.08, 0.02, 4.7);
      for (let j = 0; j < 3; j++)
        block(g, c, sign * 0.53, -8 - j * 2, 0.07, 1.36, 0.4, 0.04).rotation.z =
          -sign * 0.54;
    }
    block(g, c, 0, 0, 4.8, 7.65, 0.5, 0.55);
    block(g, white, 0, -0.27, 4.62, 7.5, 0.03, 0.07);
    if (line)
      for (let j = 0; j < 28; j++)
        block(
          g,
          (j + Math.floor(j / 14)) % 2 ? white : 0x101022,
          (j % 14) * 0.5 - 3.25,
          Math.floor(j / 14) * 0.5,
          0.06,
          0.5,
          0.5,
          0.04,
        );
    else block(g, c, 0, 0, 0.06, 7, 0.18, 0.05);
  });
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
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(model);
      renderer.resetState();
      renderer.render(scene, camera);
    },
    onRemove() {
      cube.dispose();
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
