import * as T from 'three';
import { contactShadow, headlightBeams, plateMap } from './carFinish';
import { solid } from './carMesh';
import { flags, fiat } from './linea';
import { buildDriver } from './roachDriver';

type Part = [string, string, string];
const packs = import.meta.glob<Record<string, Part>>(
  '../../assets/linea.local.json',
  { eager: true, import: 'default' },
);

function bytes(data: string) {
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
}
function unpack([positions, normals, indices]: Part) {
  const geo = new T.BufferGeometry();
  const xyz = Float32Array.from(
    new Int16Array(bytes(positions)),
    (x) => x / 10000,
  );
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3));
  geo.setAttribute(
    'normal',
    new T.BufferAttribute(new Int8Array(bytes(normals)), 3, true),
  );
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes(indices)), 1));
  return geo;
}
function finish(
  color: number,
  metalness = 0.08,
  roughness = 0.55,
  opacity = 1,
) {
  return new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
    transparent: opacity < 1,
    depthWrite: opacity === 1,
    opacity,
  });
}
export function importedLinea() {
  const pack = packs['../../assets/linea.local.json'];
  if (!pack) return;
  const car = new T.Group(),
    body = new T.Group(),
    wheel = new T.Group();
  car.name = 'Taksi çıkması Linea · 59 APT 333';
  body.scale.setScalar(0.972);
  car.add(body, contactShadow());
  const black = finish(0x13151a),
    chrome = finish(0xdce1e5, 0.75, 0.24);
  const lights = finish(0xdce3ea, 0.42, 0.19),
    brake = finish(0x71000a, 0.38, 0.25, 0.93);
  lights.emissive.set(0xfff5de);
  lights.emissiveIntensity = 0;
  brake.emissive.set(0x850004);
  brake.emissiveIntensity = 0.35;
  const glass = finish(0x172436, 0.21, 0.14, 0.51);
  const materials: Record<string, T.MeshStandardMaterial> = {
    body2: chrome,
    body3: chrome,
    body5: chrome,
    body11: lights,
    body25: lights,
    body12: finish(0x504940),
    body13: finish(0x383537),
    body14: finish(0x393436),
    body16: chrome,
    body26: finish(0xffae03, 0.21, 0.26),
    body27: chrome,
    body28: brake,
    body31: brake,
    body34: glass,
    window: glass,
    body35: chrome,
    body36: glass,
    body37: brake,
    wheel16: finish(0x940518),
    wheel38: finish(0x424349),
    wheel39: chrome,
    wheel40: chrome,
    clear: finish(0xd5e4f2, 0.1, 0.1, 0.18),
    mist: finish(0xc2bda1, 0.05, 0.65, 0.78),
  };
  for (const [key, data] of Object.entries(pack)) {
    const geo = unpack(data);
    const mesh = new T.Mesh(geo, materials[key] ?? black);
    mesh.name = key === 'body37' ? 'brake-light' : key;
    if (key === 'mist') {
      const p = geo.attributes.position;
      const colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
      for (let i = 0; i < p.count; i++) {
        const v =
          0.72 + 0.23 * Math.sin(p.getX(i) * 52) * Math.sin(p.getZ(i) * 39);
        colors.setXYZ(i, v, v, v);
      }
      geo.setAttribute('color', colors);
      mesh.material.vertexColors = true;
    }
    if (key.startsWith('wheel')) wheel.add(mesh);
    else body.add(mesh);
  }
  wheel.name = 'wheel';
  for (const side of [-1, 1])
    for (const y of [-1.259, 1.422]) {
      const unit = wheel.clone();
      unit.position.set(side * 0.8, y, 0.324);
      unit.scale.x = side;
      body.add(unit);
    }
  const plate = new T.MeshBasicMaterial({
    map: plateMap('59 APT 333', 'ADRES OTOMOTİV'),
  });
  const flag = new T.MeshBasicMaterial({ map: flags() });
  const badge = new T.MeshBasicMaterial({ map: fiat() });
  function decal(
    mat: T.Material,
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = new T.Mesh(geo, mat);
    mesh.rotation.set(Math.PI / 2, y > 0 ? Math.PI : 0, 0);
    mesh.position.set(x, y, z);
    body.add(mesh);
  }
  for (const y of [2.379, -2.325]) {
    solid(
      body,
      black,
      [0.64, 0.058, 0.161],
      [0, y - Math.sign(y) * 0.03, 0.49],
      0.01,
    );
    decal(plate, new T.PlaneGeometry(0.62, 0.145), 0, y, 0.49);
  }
  for (const z of [0.65, 0.703, 0.758]) {
    solid(body, chrome, [0.82, 0.009, 0.009], [0, 2.36, z]);
  }
  for (const side of [-1, 1])
    decal(flag, new T.PlaneGeometry(0.127, 0.078), side * 0.274, 2.366, 0.715);
  decal(badge, new T.CircleGeometry(0.052, 32), 0.004, 2.369, 0.741);
  decal(badge, new T.CircleGeometry(0.047, 32), 0, -2.232, 1.01);
  // The donor model has an open underside below the rear bumper.
  solid(body, black, [1.44, 1, 0.13], [0, -1.68, 0.29], 0.06);
  solid(body, black, [0.23, 0.48, 0.16], [-0.48, -1.96, 0.245], 0.05);
  const pipe = new T.Mesh(
    new T.CylinderGeometry(0.044, 0.044, 0.34, 16),
    black,
  );
  pipe.position.set(-0.48, -2.18, 0.218);
  body.add(pipe);
  const window = body.getObjectByName('window')!;
  const driver = buildDriver((fraction) => {
    window.scale.z = 1 - fraction;
    window.position.z = 0.97 * fraction;
    window.visible = fraction < 0.99;
  });
  driver.root.position.set(-0.38, 0.18, 1.005);
  const beams = headlightBeams();
  car.add(driver.root, beams);
  function updateSignals(
    state: { horn?: boolean; flash?: boolean; highBeam?: boolean },
    dt: number,
  ) {
    beams.visible = !!state.highBeam;
    lights.emissiveIntensity = state.highBeam ? 5.2 : 0;
    return driver.update(!!state.horn, dt, !!state.flash);
  }
  return Object.assign(car, { driver, updateSignals });
}
