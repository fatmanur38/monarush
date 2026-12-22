import { arches } from '../effects/arches';
import { power } from '../effects/power';
import { Feed, sources, type Source } from '../effects/feed';
import { hazard, skid, explosion } from '../effects/hazards';
import { pickup } from '../effects/pickups';
import { Sparks, release } from '../effects/visuals';
import type { Kit } from '../adapter';
import * as T from 'three';
import { MercatorCoordinate, type CustomLayerInterface } from 'maplibre-gl';
import { pose, type Course } from '../track';
import { roadGuide } from '../effects/roadGuide';

export function course(kit: Kit, track: Course): CustomLayerInterface {
  const { boxes, gates } = track;
  const scene = new T.Scene(),
    camera = new T.Camera();
  const checkpoints = arches(track);
  scene.add(checkpoints.root);
  // The standard sprint is one straight look ahead. A drawn track has turns.
  const road = track.custom ? roadGuide(track) : undefined;
  if (road) scene.add(road.mesh);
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
    // Solo races have no feed from the server.
    const next = kit.next ?? feed.next;
    checkpoints.update(next, frame);
    road?.update(next);
    particles.update(delta);
    crates.forEach((item, i) =>
      item.update(now, kit.available[i], i, particles),
    );
    locate();
    if (source) {
      powers.root.visible = true;
      const state = kit.read(now);
      if (state.shield || powers.shellVisible()) {
        inverse.copy(camera.projectionMatrix).invert();
        const e = inverse.elements;
        eye.set(e[8], e[9], e[10]).divideScalar(e[11] || 1);
      }
      powers.update(source, state, vehicle, eye, particles, frame, delta);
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
  let repaint: (() => void) | undefined;
  let renderer: T.WebGLRenderer;
  return {
    id: 'sivas',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, context) {
      repaint = () => map.triggerRepaint();
      source = sources.get(map);
      if (source)
        feed.connect(source, impact, (next) => {
          if (next === gates.length) checkpoints.celebrate(particles);
          map.triggerRepaint();
        });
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
      if (particles.mesh.visible) repaint?.();
    },
    onRemove() {
      feed.close();
      source = undefined;
      repaint = undefined;
      release(scene);
      renderer.dispose();
    },
  };
}
