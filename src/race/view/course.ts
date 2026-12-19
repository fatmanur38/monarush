import { power } from '../effects/power';
import { Feed, sources, type Source } from '../effects/feed';
import { hazard, skid, explosion } from '../effects/hazards';
import { pickup } from '../effects/pickups';
import { Sparks, release } from '../effects/visuals';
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
  const particles = new Sparks();
  scene.add(particles.mesh);
  const crates = boxes.map((p) => {
    const item = pickup();
    item.group.position.set(p.x - gates[0].x, p.y - gates[0].y, 0);
    scene.add(item.group);
    return item;
  });
  const hazards = kit.traps.map((t) => {
    const h = hazard(t.kind);
    h.group.position.set(t.x - gates[0].x, t.y - gates[0].y, 0);
    h.group.rotation.z = -t.heading;
    scene.add(h.group);
    return h;
  });
  const powers = power();
  scene.add(powers.root);
  powers.root.visible = false;
  const eye = new T.Vector3(),
    inverse = new T.Matrix4();
  const feed = new Feed();
  let source: Source | undefined;
  let iceUntil = 0,
    lastIce = 0;
  const vehicle = new T.Vector3();
  function locate() {
    if (!source) return;
    const mc = MercatorCoordinate.fromLngLat(source.driver);
    vehicle.set((mc.x - origin.x) / scale, (origin.y - mc.y) / scale, 0);
  }
  function impact(kind: string, end: number, actorId: string) {
    if (kind === 'bomb' && source) {
      // Area damage has no projectile. Bias debris away from the last known source.
      locate();
      const actor = source.room
        ?.getSnapshot()
        .peers.find((p) => p.id === actorId)?.state;
      const x = actor
        ? (source.driver.lng - actor.lng) *
          Math.cos((actor.lat * Math.PI) / 180)
        : 0;
      const y = actor ? source.driver.lat - actor.lat : 0;
      const magnitude = 2.4 / Math.max(0.00001, Math.hypot(x, y));
      explosion(particles, vehicle.x, vehicle.y, x * magnitude, y * magnitude);
      return;
    }
    if (kind === 'absorbed') powers.absorb();
    if (kind === 'ice') iceUntil = end;
    const name =
      kind === 'ice'
        ? 'Buz'
        : kind === 'mine'
          ? 'Mayın'
          : kind === 'barrier'
            ? 'Bariyer'
            : '';
    if (!name) return;
    let closest = -1,
      distance = Infinity;
    locate();
    kit.traps.forEach((trap, i) => {
      if (trap.kind !== name) return;
      const d = hazards[i].group.position.distanceToSquared(vehicle);
      if (d < distance) {
        distance = d;
        closest = i;
      }
    });
    if (closest >= 0) hazards[closest].impact(particles, performance.now());
  }

  let last = 0;
  function animate() {
    const now = Date.now();
    const frame = performance.now();
    const delta = last ? (frame - last) / 1000 : 0;
    last = frame;
    particles.update(delta);
    crates.forEach((item, i) =>
      item.update(now, kit.available[i], i, particles),
    );
    locate();
    if (source) {
      powers.root.visible = true;
      inverse.copy(camera.projectionMatrix).invert();
      const e = inverse.elements;
      eye.set(e[8], e[9], e[10]).divideScalar(e[11] || 1);
      powers.update(
        source,
        kit.read(now),
        vehicle,
        eye,
        particles,
        frame,
        delta,
      );
    }
    hazards.forEach((h, i) => h.update(kit.traps[i].active, frame));
    if (source && now < iceUntil && frame - lastIce > 55) {
      const { speed, heading } = source.driver;
      if (Math.abs(speed) > 1)
        skid(particles, vehicle.x, vehicle.y, heading, speed);
      lastIce = frame;
    }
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
      source = sources.get(map);
      if (source) feed.connect(source, impact, () => {});
      renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context });
      renderer.autoClear = false;
    },
    render(_, args) {
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(model);
      animate();
      renderer.resetState();
      renderer.render(scene, camera);
    },
    onRemove() {
      feed.close();
      release(scene);
      renderer.dispose();
    },
  };
}
