import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { Exhaust } from '../src/lib/exhaust.ts';

test('Linea smoke follows the tailpipe, remains on the street, and fades at rest', () => {
  const cloud = new Exhaust(),
    car = new Group(),
    at = { x: 0, y: 0 };
  cloud.emit(car, at, 1, 0, 0, 0);
  cloud.update(at, 1, 0);
  assert.equal(cloud.mesh.visible, false);
  cloud.emit(car, at, 1, 0, 5, 100);
  cloud.update(at, 1, 100);
  const data = cloud.mesh.geometry.getAttribute('puff');
  assert.ok(Math.abs(data.getX(0) + 0.47) < 0.001);
  assert.ok(Math.abs(data.getY(0) + 2.28) < 0.001);
  cloud.update({ x: 0, y: -3 }, 1, 200);
  assert.ok(data.getY(0) < -5);
  cloud.emit(car, at, 1, 0, 0, 210);
  cloud.update(at, 1, 1200);
  assert.equal(cloud.mesh.visible, false);
  cloud.dispose();
});
