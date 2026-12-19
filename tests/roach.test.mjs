import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshBasicMaterial, Vector3 } from 'three';
import { rollingWindow, surface } from '../src/lib/carMesh.ts';
import { HeadlightFlash } from '../src/lib/headlightFlash.ts';
import { buildDriver } from '../src/lib/roachDriver.ts';

function setup() {
  const pane = surface(new Group(), new MeshBasicMaterial(), 8, 4, (u, v) => [-0.44 + v * 0.1, u, v * 0.45]);
  const driver = buildDriver(rollingWindow(pane, 8));
  const head = driver.root.getObjectByName('roach-head');
  const left = driver.root.getObjectByName('left-glove');
  const right = driver.root.getObjectByName('right-glove');
  const shoulders = driver.root.getObjectByName('roach-shoulders');
  return { pane, head, left, right, shoulders, frame: driver.update };
}

test('the window opens before the driver leans out and closes after re-entry', () => {
  const { pane, head, frame, shoulders, left, right } = setup();
  const start = head.position.clone();
  assert.equal(frame(false, 0.1), false);
  assert.equal(pane.visible, true);
  assert.equal(frame(true, 0.05), true);
  assert.ok(pane.morphTargetInfluences[0] > 0 && pane.morphTargetInfluences[0] < 1);
  assert.equal(head.position.x, start.x);
  for (let i = 0; i < 50; i++) {
    frame(true, 0.01);
    if (head.position.x < -0.2) assert.equal(pane.visible, false);
  }
  // The face peeks about 23 cm past the sill. Both shoulders stay inside.
  assert.ok(head.position.x > -0.71 && head.position.x < -0.55);
  assert.ok(head.position.z < 0.3 && shoulders.position.x > -0.4);
  assert.ok(new Vector3(0, 1, 0).applyQuaternion(head.quaternion).y < -0.9);
  assert.ok(left.position.x < -0.44 && right.position.x < -0.44);
  const heights = Array.from({ length: 24 }, () => {
    frame(true, 1 / 30);
    return head.position.z;
  });
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.025);
  for (let i = 0; i < 40; i++) {
    frame(false, 0.01);
    if (pane.visible) assert.ok(head.position.x > -0.1);
  }
  assert.ok(start.equals(head.position));
  assert.equal(pane.morphTargetInfluences[0], 0);
  assert.equal(frame(false, 0.1), false);
});

test('rapid key changes reverse the current gesture without restarting or getting stuck', () => {
  const { pane, head, frame } = setup();
  frame(true, 0.21);
  const partial = head.position.x;
  frame(false, 0.03);
  assert.ok(head.position.x > partial && head.position.x < 0);
  frame(true, 0.04);
  assert.ok(head.position.x < partial);
  assert.equal(frame(false, 0.4), false);
  assert.equal(pane.visible, true);
  assert.ok(Math.abs(head.position.x) < 1e-6);
});

test('flashing only moves the left arm out, even when handing off from the horn', () => {
  const { pane, head, shoulders, left, right, frame } = setup();
  const seated = [head, shoulders, right].map((part) => part.position.clone());
  frame(false, 0.4, true);
  const heights = Array.from({ length: 24 }, () => {
    frame(false, 1 / 30, true);
    return left.position.z;
  });
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.2);
  assert.ok(left.position.x < -0.44 && !pane.visible);
  for (const [i, part] of [head, shoulders, right].entries()) assert.ok(part.position.equals(seated[i]));
  frame(true, 0.45, true);
  assert.ok(head.position.x < -0.44);
  frame(false, 0.35, true);
  assert.ok(head.position.equals(seated[0]) && right.position.equals(seated[2]));
  assert.ok(left.position.x < -0.44 && !pane.visible);
  assert.equal(frame(false, 0.35, false), false);
  assert.ok(left.position.x > -0.44 && pane.visible);
});

test('tap flashes twice, holding repeats and pausing cancels every input', () => {
  const lights = new HeadlightFlash();
  lights.set('keyboard', true, 100);
  lights.set('keyboard', false, 115);
  assert.deepEqual(
    [120, 400, 530, 780].map((t) => lights.sample(t).highBeam),
    [true, false, true, false],
  );
  assert.equal(lights.sample(800).flash, false);
  lights.set('keyboard', true, 900);
  lights.set('touch', true, 1100);
  lights.set('keyboard', false, 1300);
  assert.ok(lights.sample(1950).highBeam);
  lights.reset();
  assert.deepEqual(lights.sample(1960), { flash: false, highBeam: false });
});
