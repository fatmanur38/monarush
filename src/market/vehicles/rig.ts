import * as THREE from 'three';
import { buildDriver } from '../../lib/roachDriver.ts';
import type { Model } from './catalog.ts';

// Metres in the normalized car frame, measured at the driver's window sill.
const seats: Record<Model['modelKey'], [number, number, number, number]> = {
  tipo: [-0.38, 0.11, 0.97, 1],
  broadway: [-0.34, 0.1, 0.88, 0.91],
  clio: [-0.36, 0.08, 0.93, 0.96],
  carry: [-0.29, 0.9, 1.27, 0.95],
  isuzu: [-0.53, 1.98, 1.17, 0.98],
  beetle: [-0.33, 0.08, 0.915, 0.91],
};

type Motion = {
  speed?: number;
  wheelAngle?: number;
  horn?: boolean;
  flash?: boolean;
};

export function installRig(car: THREE.Group, key: Model['modelKey']) {
  // These exports share a single material across the cabin windows.
  car.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const glass = node.material;
    if (
      glass.transparent &&
      /^(glass|d_glass|Material_326|Window|vMAT_Glass_069)$/.test(glass.name)
    ) {
      glass.opacity = Math.min(glass.opacity, 0.22);
      glass.depthWrite = false;
    }
  });
  const driver = buildDriver(() => {});
  const [x, y, z, scale] = seats[key];
  driver.root.position.set(x, y, z);
  driver.root.scale.setScalar(scale);
  car.add(driver.root);

  // Wrap the imported wheel centres in game axes so steering and roll
  // don't overwrite the model's bind rotations.
  const wheels: THREE.Group[] = [];
  if (key === 'carry') {
    car.updateMatrixWorld(true);
    for (const name of ['frontLeft', 'frontRight', 'rearLeft', 'rearRight']) {
      const mesh = car.getObjectByName(name);
      if (!mesh) continue;
      const axle = new THREE.Group();
      axle.rotation.order = 'ZXY';
      mesh.getWorldPosition(axle.position);
      car.worldToLocal(axle.position);
      car.add(axle);
      axle.attach(mesh);
      wheels.push(axle);
    }
  }
  return function update(state: Motion, dt: number) {
    for (const axle of wheels) {
      if (axle.position.y > 0) axle.rotation.z = -(state.wheelAngle ?? 0);
      axle.rotation.x -= ((state.speed ?? 0) * dt) / 0.3;
    }
    return driver.update(!!state.horn, dt, !!state.flash);
  };
}
