import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { Ghost, hidesPlayer } from '../src/lib/ghost.ts';

test('only cars between the chase camera and the player turn see-through', () => {
  assert.ok(hidesPlayer(0, -4.5, 0));
  assert.ok(hidesPlayer(-9, 0, Math.PI / 2));
  assert.ok(!hidesPlayer(0, 6, 0), 'ahead');
  assert.ok(!hidesPlayer(2.3, 0, 0), 'alongside');
  assert.ok(!hidesPlayer(5, -6, 0), 'another lane');
  assert.ok(!hidesPlayer(0, -30, 0), 'behind the camera');
});

test('a ghost covers late-loading parts and restores every material', () => {
  const part = (opacity) => new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ opacity, transparent: opacity < 1 }));
  const car = new Group(), body = part(1), glass = part(0.4), ghost = new Ghost();
  car.add(body);
  ghost.set(car, true);
  car.add(glass);
  ghost.set(car, true);
  ghost.set(car, true);
  assert.ok(Math.abs(body.material.opacity - 0.22) < 1e-9 && body.material.transparent);
  assert.ok(Math.abs(glass.material.opacity - 0.088) < 1e-9);
  ghost.set(car, false);
  assert.deepEqual([body.material.opacity, body.material.transparent, body.material.depthWrite], [1, false, true]);
  assert.deepEqual([glass.material.opacity, glass.material.transparent], [0.4, true]);
});
