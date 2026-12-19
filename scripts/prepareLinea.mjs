// Local Sketchfab export 340f01c616834cbda7f45c761cfb5e05 by KOElkast1007.
// Bake only the visible game geometry. Never copy the GLB to public/ or dist/.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const source = 'assets/fiat_linea.glb';
const output = 'assets/linea.local.json';
if (!existsSync(source)) {
  rmSync(output, { force: true });
  console.info('No local Linea asset, using the procedural sedan.');
} else {
  const glb = readFileSync(source);
  const end = 20 + glb.readUInt32LE(12);
  const g = JSON.parse(glb.toString('utf8', 20, end));
  if (
    g.nodes[87]?.name !== 'wing_lf_ok_glass_0' ||
    g.nodes[160]?.name !== 'wheel_hidrovacuo.1_0'
  )
    throw Error('Unexpected Linea mesh layout');
  const parts = new Map();
  // This export uses tightly packed float vectors and uint32 indices.
  function attribute(id, width, Type = Float32Array) {
    const a = g.accessors[id],
      view = g.bufferViews[a.bufferView];
    if (
      a.componentType !== (width === 1 ? 5125 : 5126) ||
      (view.byteStride && view.byteStride !== width * 4)
    )
      throw Error('Unsupported Linea accessor');
    const offset =
      glb.byteOffset + end + 8 + (view.byteOffset || 0) + (a.byteOffset || 0);
    return new T.BufferAttribute(
      new Type(glb.buffer, offset, a.count * width).slice(),
      width,
    );
  }
  function add(key, geometry) {
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(geometry);
  }
  function visit(id, parent) {
    const node = g.nodes[id];
    const local = new T.Object3D();
    if (node.translation) local.position.fromArray(node.translation);
    if (node.scale) local.scale.fromArray(node.scale);
    if (node.rotation) local.quaternion.fromArray(node.rotation);
    local.updateMatrix();
    const world = parent
      .clone()
      .multiply(
        node.matrix ? new T.Matrix4().fromArray(node.matrix) : local.matrix,
      );
    for (const child of node.children ?? []) visit(child, world);
    // Skip engine, hidden helpers, donor plates and duplicate wheels.
    if (
      node.mesh == null ||
      (id >= 11 && id <= 25) ||
      (id >= 45 && id <= 62) ||
      (id >= 71 && id <= 75) ||
      [66, 70, 81, 82, 86, 97, 99, 105, 106, 157, 158].includes(id) ||
      id > 164
    )
      return;
    const p = g.meshes[node.mesh].primitives[0];
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', attribute(p.attributes.POSITION, 3));
    geo.setAttribute('normal', attribute(p.attributes.NORMAL, 3));
    geo.setIndex(attribute(p.indices, 1, Uint32Array));
    geo.applyMatrix4(world);
    if (id >= 160) geo.translate(-0.8, -1.422, -0.324);
    if (id === 87) {
      for (const side of [-1, 1]) {
        const indices = Array.from(geo.index.array).filter(
          (i) => side * geo.attributes.position.getX(i) > 0,
        );
        add(side === 1 ? 'mist' : 'clear', geo.clone().setIndex(indices));
      }
    } else
      add(
        id === 113 ? 'window' : (id >= 160 ? 'wheel' : 'body') + p.material,
        geo,
      );
  }
  const transform = new T.Matrix4()
    .makeRotationX(Math.PI / 2)
    .setPosition(0, 0, 0.648);
  visit(g.scenes[g.scene ?? 0].nodes[0], transform);
  const encode = (array) => Buffer.from(array.buffer).toString('base64');
  const packed = {};
  for (const [key, list] of parts) {
    const geo = mergeGeometries(list);
    if (geo.attributes.position.count >= 65536)
      throw Error('Linea mesh too large');
    packed[key] = [
      encode(
        Int16Array.from(geo.attributes.position.array, (x) =>
          Math.round(x * 10000),
        ),
      ),
      encode(
        Int8Array.from(geo.attributes.normal.array, (x) => Math.round(x * 127)),
      ),
      encode(Uint16Array.from(geo.index.array)),
    ];
  }
  writeFileSync(output, JSON.stringify(packed));
}
