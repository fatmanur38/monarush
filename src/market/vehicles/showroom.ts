import { installRig } from './rig';
import { models, type Model } from './catalog';
import * as THREE from 'three';
import { contactShadow, plateMap } from '../../lib/carFinish';

const urls = import.meta.glob<string>('./models/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
});
export const modelUrl = (model: Model) =>
  urls[
    './models/' +
      model.modelKey +
      (model.modelKey === 'isuzu' ? '.local' : '') +
      '.glb'
  ];

export async function loadModel(model: Model) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]);
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(modelUrl(model));
  const pose = new THREE.Group();
  pose.add(scene);
  pose.rotation.set(Math.PI / 2, 0, model.yaw, 'ZXY');
  const box = new THREE.Box3().setFromObject(pose, true);
  const scale = model.length / (box.max.y - box.min.y);
  const center = box.getCenter(new THREE.Vector3());
  pose.scale.setScalar(scale);
  pose.position.set(-center.x, -center.y, -box.min.z).multiplyScalar(scale);
  const car = new THREE.Group();
  const shadow = contactShadow();
  shadow.scale.set(model.length / 4.6, model.length / 4.5, 1);
  car.add(pose, shadow);
  if (model.modelKey === 'beetle') {
    const face = new THREE.MeshBasicMaterial({
      map: plateMap(model.plate, 'MONARUSH'),
    });
    const rim = new THREE.MeshStandardMaterial({ color: 0x191919 });
    // Front and rear chrome bumpers have different offsets from the centre.
    for (const [y, z] of [
      [2.049, 0.407],
      [-1.996, 0.402],
    ]) {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.558, 0.024, 0.142),
        rim,
      );
      frame.position.set(0, y, z);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.1375), face);
      plate.rotation.set(Math.PI / 2, y > 0 ? Math.PI : 0, 0);
      plate.position.y = Math.sign(y) * 0.0125;
      frame.add(plate);
      car.add(frame);
    }
  }
  return Object.assign(car, { updateRig: installRig(car, model.modelKey) });
}
export function disposeModel(root: THREE.Group) {
  const textures = new Set<THREE.Texture>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material))
        if (value instanceof THREE.Texture) textures.add(value);
      material.dispose();
    }
    if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
  });
  textures.forEach((t) => {
    t.dispose();
    if (t.image instanceof ImageBitmap) t.image.close();
  });
}

export function availableVehicle(value: unknown) {
  if (value === 'linea' || value === 'corolla') return value;
  return (
    models.find((model) => model.modelKey === value && modelUrl(model))
      ?.modelKey ?? 'rio'
  );
}
