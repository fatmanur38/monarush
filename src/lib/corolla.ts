import * as T from 'three';
import modelUrl from '../../assets/corolla.glb?url';
import { contactShadow, headlightBeams, plateMap } from './carFinish';
import { buildDriver } from './roachDriver';

// Blender Boy's 2017 E170, adapted under CC BY-SA 4.0. See README.
let template: Promise<T.Group> | undefined;
function load() {
  return (template ??= import('three/addons/loaders/GLTFLoader.js')
    .then(async ({ GLTFLoader }) => {
      const { scene } = await new GLTFLoader().loadAsync(modelUrl);
      return scene;
    })
    .catch((error) => {
      template = undefined;
      throw error;
    }));
}

export function corolla(
  plate: string,
  fallback: () => T.Group,
  repaint?: () => void,
) {
  const car = new T.Group();
  car.name = 'Toyota Corolla E170 · ' + plate;
  // Controllers bind the axles and brake material synchronously, before the GLB arrives.
  const wheels: T.Group[] = [];
  for (const side of [-1, 1])
    for (const [y, z] of [
      [1.363, 0.335],
      [-1.332, 0.325],
    ]) {
      const wheel = new T.Group();
      wheel.name = 'wheel';
      wheel.position.set(side * 0.801, y, z);
      wheel.scale.x = -side;
      wheels.push(wheel);
      car.add(wheel);
    }
  const brakes = new T.MeshStandardMaterial({
    color: 0x8e0313,
    emissive: 0xa00208,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.3,
  });
  const stop = new T.Mesh(new T.BoxGeometry(0.36, 0.03, 0.033), brakes);
  stop.position.set(0, -1.825, 1.11);
  stop.name = 'brake-light';
  car.add(stop);
  const beams = headlightBeams();
  let light: T.MeshStandardMaterial | undefined;
  const pane = new T.Group();
  const driver = buildDriver((f) => {
    pane.position.z = 0.96 * f;
    pane.scale.z = 1 - f;
    pane.visible = f < 0.99;
  });
  driver.root.position.set(-0.37, 0.15, 1.02);
  car.add(pane, driver.root, beams, contactShadow());
  const plateFinish = new T.MeshBasicMaterial({
    map: plateMap(plate, 'MONARUSH'),
  });
  for (const [y, z] of [
    [2.336, 0.53],
    [-2.26, 0.79],
  ]) {
    const tag = new T.Mesh(new T.PlaneGeometry(0.57, 0.135), plateFinish);
    tag.rotation.set(Math.PI / 2, y > 0 ? Math.PI : 0, 0);
    tag.position.set(0, y, z);
    car.add(tag);
  }
  car.visible = false;
  car.userData.ready = load()
    .then((scene) => {
      if (car.userData.disposed) return;
      for (const obj of scene.children) {
        if (!(obj instanceof T.Mesh)) continue;
        const key = obj.name;
        const material: T.MeshStandardMaterial =
          key === 'brake' ? brakes : obj.material.clone();
        const part = new T.Mesh(obj.geometry.clone(), material);
        part.name = key;
        if (key === 'paint') {
          material.metalness = 0.43;
          material.roughness = 0.24;
        }
        if (key === 'silver' || key === 'rim') {
          material.metalness = 0.74;
          material.roughness = 0.23;
        }
        if (key === 'lens' || key === 'glass' || key === 'window') {
          material.transparent = true;
          material.depthWrite = false;
          material.opacity = key === 'lens' ? 0.21 : 0.52;
          material.roughness = 0.15;
          material.side = T.FrontSide;
        }
        if (key === 'light') {
          light = material;
          light.emissive.set(0xfff6db);
          light.emissiveIntensity = beams.visible ? 5.2 : 0;
        }
        if (['rim', 'tyre', 'alloy'].includes(key)) {
          for (const wheel of wheels) wheel.add(part.clone());
        } else if (key === 'window') pane.add(part);
        else car.add(part);
      }
      car.visible = true;
      repaint?.();
    })
    .catch((error) => {
      if (car.userData.disposed) return;
      console.error('Corolla modeli yüklenemedi', error);
      car.userData.failed = true;
      for (const child of car.children) child.visible = false;
      car.add(fallback());
      car.visible = true;
      repaint?.();
    });
  function updateSignals(
    state: { horn?: boolean; flash?: boolean; highBeam?: boolean },
    dt: number,
  ) {
    beams.visible = !!state.highBeam;
    if (light) light.emissiveIntensity = state.highBeam ? 5.2 : 0;
    return driver.update(!!state.horn, dt, !!state.flash);
  }
  return Object.assign(car, { driver, updateSignals });
}
