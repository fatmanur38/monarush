import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { models } from '../src/market/vehicles/catalog.ts';
import { installRig } from '../src/market/vehicles/rig.ts';

test('every imported car has a seated driver who leans out and returns', () => {
  for (const { modelKey } of models) {
    const car = new Group();
    const update = installRig(car, modelKey);
    const head = car.getObjectByName('roach-head');
    const position = () => head.getWorldPosition(new Vector3());
    const start = position();
    assert.ok(start.x < 0 && start.z > 0.95, modelKey);
    assert.ok(update({ horn: true }, 0.45));
    assert.ok(position().x < start.x - 0.5, modelKey);
    assert.equal(update({}, 0.45), false);
    assert.ok(position().distanceTo(start) < 1e-6);
  }
});

test('Carry tyres face forward, turn with steering and roll around fixed centres', async () => {
  const bytes = readFileSync('src/market/vehicles/models/carry.glb');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Keep the real mesh data but skip texture decoding in the Node test.
  loader.register((parser) => ({
    name: 'geometry-only',
    beforeRoot() {
      for (const mesh of parser.json.meshes)
        for (const primitive of mesh.primitives) delete primitive.material;
    },
  }));
  const { scene } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const car = new Group();
  car.add(scene);
  scene.rotation.set(
    Math.PI / 2,
    0,
    models.find((m) => m.modelKey === 'carry').yaw,
    'ZXY',
  );
  const update = installRig(car, 'carry');
  const wheels = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'].map(
    (name) => car.getObjectByName(name),
  );
  const center = (w) => w.getWorldPosition(new Vector3());
  const centers = wheels.map(center);
  for (const w of wheels) {
    const size = new Box3().setFromObject(w, true).getSize(new Vector3());
    assert.ok(size.x < 0.5 * size.y, w.name);
  }
  update({ wheelAngle: 0.35, speed: 4 }, 0.05);
  for (const [i, w] of wheels.entries()) {
    assert.equal(w.parent.rotation.z, i < 2 ? -0.35 : 0);
    assert.ok(w.parent.rotation.x < 0);
    assert.ok(center(w).distanceTo(centers[i]) < 1e-5);
  }
  update({ wheelAngle: 0 }, 0.05);
  for (const w of wheels) assert.ok(Math.abs(w.parent.rotation.z) < 1e-6);
});
