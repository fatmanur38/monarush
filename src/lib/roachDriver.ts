import * as THREE from 'three';
import { batch, mix, seam, type Point } from './carMesh.ts';

const { sin, cos, PI } = Math;
const ease = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);

/** Local +Y faces the road. The origin is the driver's position at sill height.
 * All parts, including the gloves, belong to the car's disposal tree. */
export function buildDriver(lowerWindow: (fraction: number) => void) {
  const root = new THREE.Group();
  root.name = 'roach-driver';
  function finish(color: number, roughness = 0.48) {
    return new THREE.MeshStandardMaterial({ color, roughness });
  }
  const shell = finish(0x96380e, 0.28),
    belly = finish(0xe17624),
    edge = finish(0x431608, 0.36);
  const dark = finish(0x1d0c0b),
    ivory = finish(0xfff3d1),
    glove = finish(0xfff8e6);
  const ink = finish(0x100b11, 0.72),
    red = finish(0xe6371d);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  function group(parent: THREE.Group, at: Point = [0, 0, 0]) {
    const part = new THREE.Group();
    part.position.set(...at);
    parent.add(part);
    return part;
  }
  function oval(parent: THREE.Group, mat: THREE.Material, at: Point, x: number, y = x, z = x) {
    const part = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat);
    part.position.set(...at);
    part.scale.set(x, y, z);
    parent.add(part);
    return part;
  }
  // A segmented abdomen, two overlapping wing covers and a pair of hind legs.
  // Stretch between joints, keeping the driver anchored to the seat as it leans.
  const axis = new THREE.Vector3(0, 0, 1),
    delta = new THREE.Vector3();
  function link(part: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
    delta.subVectors(b, a);
    part.position.lerpVectors(a, b, 0.5);
    part.scale.z = delta.length() * (part instanceof THREE.Group ? 1 : 0.54);
    part.quaternion.setFromUnitVectors(axis, delta.normalize());
  }
  const abdomen = group(root);
  oval(abdomen, edge, [0, 0, 0], 0.142, 0.114, 0.55);
  for (let i = 0; i < 6; i++) {
    const r = 0.141 * Math.sqrt(1 - ((i - 2.5) / 3.8) ** 2);
    oval(abdomen, i % 2 ? shell : belly, [0, 0.022, i * 0.14 - 0.36], r, 0.118, 0.125);
  }
  for (const s of [-1, 1]) {
    oval(abdomen, shell, [s * 0.063, -0.067, 0], 0.079, 0.071, 0.48).rotation.y = -s * 0.06;
    seam(
      root,
      dark,
      [
        [s * 0.09, -0.025, -0.17],
        [s * 0.19, 0.15, -0.14],
        [s * 0.17, 0.32, -0.38],
      ],
      0.023,
    );
  }
  batch(abdomen);
  const shoulders = group(root);
  shoulders.name = 'roach-shoulders';
  oval(shoulders, edge, [0, 0, 0], 0.181, 0.14, 0.164);
  oval(shoulders, shell, [0, 0.033, 0.032], 0.171, 0.14, 0.158);
  for (let i = 0; i < 3; i++) oval(shoulders, belly, [0, 0.121, i * 0.06 - 0.072], 0.108, 0.057, 0.046);
  batch(shoulders);

  const neck = oval(root, shell, [0, 0, 0], 0.083, 0.085, 0.54);
  const head = group(root);
  head.name = 'roach-head';
  oval(head, shell, [0, 0, 0], 0.208, 0.166, 0.191);
  oval(head, belly, [0, 0.106, -0.059], 0.151, 0.09, 0.107);
  const mouth = group(head, [0, 0.192, -0.085]);
  oval(mouth, dark, [0, 0, 0], 0.091, 0.021, 0.062);
  oval(mouth, red, [0, 0.011, -0.03], 0.052, 0.014, 0.02);
  oval(mouth, ivory, [0, 0.011, 0.031], 0.074, 0.012, 0.015);
  batch(mouth);
  const sides = [-1, 1].map((s) => {
    // Large, closely spaced eyes, heavy brows, two highlights and mandibles.
    const x = s * 0.09;
    oval(head, edge, [x, 0.123, 0.045], 0.097, 0.088, 0.106);
    oval(head, ivory, [x, 0.139, 0.045], 0.091, 0.087, 0.099);
    oval(head, ink, [s * 0.074, 0.218, 0.039], 0.043, 0.023, 0.054);
    oval(head, shine, [s * 0.074 + 0.013, 0.24, 0.058], 0.012);
    oval(head, shine, [s * 0.074 - 0.01, 0.24, 0.023], 0.005);
    const brow = group(head, [x, 0.214, 0.112]);
    oval(brow, ink, [0, 0, 0], 0.107, 0.024, 0.026);

    seam(
      head,
      edge,
      [
        [s * 0.111, 0.154, -0.067],
        [s * 0.123, 0.17, -0.123],
        [s * 0.089, 0.179, -0.149],
      ],
      0.013,
    );
    const feeler = group(head, [s * 0.075, 0, 0.145]);
    seam(
      feeler,
      dark,
      [
        [0, 0, 0],
        [s * 0.048, -0.01, 0.143],
        [s * 0.181, -0.015, 0.25],
        [s * 0.328, 0.049, 0.237],
        [s * 0.375, 0.085, 0.178],
      ],
      0.01,
    );
    oval(feeler, edge, [s * 0.375, 0.085, 0.178], 0.018, 0.016, 0.027);
    oval(feeler, belly, [s * 0.376, 0.094, 0.189], 0.012);
    batch(feeler);

    // The middle pair braces on the window ledge. The front pair gestures.
    const upper = oval(root, edge, [0, 0, 0], 0.03, 0.03, 0.53);
    const fore = oval(root, dark, [0, 0, 0], 0.026, 0.026, 0.54);
    const elbow = oval(root, shell, [0, 0, 0], 0.038);
    const middleA = oval(root, edge, [0, 0, 0], 0.021, 0.021, 0.55);
    const middleB = oval(root, dark, [0, 0, 0], 0.017, 0.017, 0.55);
    const claw = oval(root, edge, [0, 0, 0], 0.04, 0.042, 0.024);
    const hand = group(root);
    oval(hand, edge, [0, 0, -0.073], 0.062, 0.055, 0.035);
    oval(hand, glove, [0, 0, -0.064], 0.058, 0.053, 0.035);
    hand.name = s < 0 ? 'left-glove' : 'right-glove';
    const fist = s > 0;
    oval(hand, glove, [0, 0, 0], 0.087, 0.06, fist ? 0.073 : 0.097);
    for (let i = -1; i <= 1; i++) {
      const finger = oval(
        hand,
        glove,
        [i * (fist ? 0.05 : 0.071), fist ? 0.027 : 0, fist ? 0.047 : 0.116 - Math.abs(i) * 0.021],
        fist ? 0.037 : 0.029,
        fist ? 0.05 : 0.032,
        fist ? 0.046 : 0.084,
      );
      finger.rotation.y = i * (fist ? 0.12 : 0.48);
    }
    oval(hand, glove, [s * (fist ? 0.039 : 0.09), 0.045, 0.002], 0.036, 0.035, 0.063).rotation.y =
      s * (fist ? -0.93 : 1.03);
    batch(hand);
    return { s, upper, fore, elbow, middleA, middleB, claw, hand, feeler, brow };
  });
  batch(head);
  let lean = 0,
    arm = 0,
    time = 0;
  const hip = new THREE.Vector3(),
    joint = new THREE.Vector3(),
    pivot = new THREE.Vector3();

  function pose() {
    const progress = Math.max(lean, arm);
    lowerWindow(ease(0, 0.23, progress));
    const reach = ease(0.23, 0.84, lean);
    const turn = ease(0.65, 1, lean);
    const beat = time * 12 + 0.65 * sin(time * 5);
    const bob = turn * 0.018 * sin(beat);
    // The sill is 44 cm left of the seat. Keep the hips in the seat and
    // turn towards the rear bumper only once the face clears the pillar.
    head.position.set(-0.67 * reach, 0.006 - 0.025 * turn, 0.178 + 0.052 * reach + bob);
    head.rotation.set(
      0.1 * turn * sin(beat * 1.6),
      0.1 * turn * cos(beat * 0.5),
      (PI / 2) * reach + 1.39 * turn + 0.085 * turn * sin(beat),
      'ZXY',
    );
    head.scale.setScalar(0.68 + 0.2 * turn);
    mouth.scale.z = 0.12 + turn * (0.72 + 0.26 * cos(beat * 2));
    for (const { s, brow, feeler } of sides) {
      brow.rotation.y = -s * (0.04 + 0.43 * turn);
      feeler.rotation.x = 1.39 * (1 - turn) + turn * 0.21 * sin(beat - 0.7 * s);
      feeler.rotation.y = s * (0.1 + 0.19 * turn * cos(beat * 0.73 + s));
      feeler.scale.setScalar(0.48 + 0.35 * turn);
    }
    const twist = 1.48 * reach;
    shoulders.position.set(-0.326 * reach, 0, -0.042 + 0.156 * reach + 0.55 * bob);
    shoulders.rotation.z = twist;
    shoulders.scale.setScalar(0.68);
    hip.set(-0.086 * reach, 0, -0.31 + 0.052 * reach);
    link(abdomen, hip, shoulders.position);
    link(neck, shoulders.position, head.position);

    for (const { s, upper, fore, elbow, middleA, middleB, claw, hand } of sides) {
      // The left hand responds to both signals. The right stays on the
      // steering wheel during a headlight flash.
      const left = s < 0;
      const action = left ? arm : lean;
      const lift = ease(0.05, 0.32, action);
      const extend = ease(0.24, 0.74, action);
      const wave = ease(0.66, 1, action);
      const pump = sin(beat * s + 0.55);
      joint.set(shoulders.position.x + s * 0.09 * cos(twist), s * 0.09 * sin(twist), shoulders.position.z);
      elbow.position.set(
        mix(s * 0.188, -0.5, extend) - (left ? 0.255 * turn : 0),
        mix(0.114, s * 0.162, extend),
        -0.111 + 0.195 * lift + 0.025 * pump * wave,
      );
      // Tuck the wrist at the opening, then rotate the palm out. Keep the
      // two hands on opposite sides of the face when looking back.
      const swing = sin(beat * 0.84);
      const wristX = left ? -0.83 - 0.177 * turn - 0.074 * swing : -0.59 - 0.055 * pump;
      const wristY = left ? 0.065 - 0.175 * reach + 0.046 * cos(beat) : 0.227;
      const height = left ? 0.285 + 0.135 * swing : 0.424 + 0.108 * pump;
      hand.position.set(
        mix(s * 0.143, -0.6, extend) + (wristX + 0.6) * wave,
        mix(0.26, s * 0.135, extend) + (wristY - s * 0.135) * wave,
        0.029 + 0.084 * lift + (height - 0.113) * wave,
      );
      hand.rotation.set(
        -0.4 + 0.54 * wave * cos(beat),
        s * (0.34 + 0.58 * pump * wave),
        wave * (left ? mix(0.77, 2.76, turn) : 2.2),
        'ZXY',
      );
      hand.scale.setScalar(0.53 + 0.47 * wave);
      link(upper, joint, elbow.position);
      link(fore, elbow.position, hand.position);
      pivot.set(-0.19 - 0.145 * reach, s * 0.18, -0.21 + 0.25 * reach);
      claw.position.set(-0.13 - 0.28 * reach, 0.18 * (1 - reach) + s * 0.197, -0.266 + 0.263 * reach);
      link(middleA, shoulders.position, pivot);
      link(middleB, pivot, claw.position);
    }
  }
  pose();

  function update(horn: boolean, dt: number, flash = false) {
    if (!horn && !flash && !lean && !arm) return false;
    // Independent progress lets overlapping signals hand off smoothly.
    lean = THREE.MathUtils.clamp(lean + (horn ? dt / 0.4 : -dt / 0.32), 0, 1);
    arm = THREE.MathUtils.clamp(arm + (horn || flash ? dt / 0.32 : -dt / 0.28), 0, 1);
    time = lean || arm ? time + dt : 0;
    pose();
    return lean > 0 || arm > 0 || horn || flash;
  }
  return { root, update };
}
