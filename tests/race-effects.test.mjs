import test from 'node:test';
import assert from 'node:assert/strict';
import { pickup } from '../src/race/effects/pickups.ts';
import { Sparks, release } from '../src/race/effects/visuals.ts';
test('pickup bursts only on consumption, scales back on the supplied deadline', () => {
  const p = pickup(),
    pool = new Sparks();
  p.update(100, 0, 0, pool);
  p.update(110, 300, 0, pool);
  p.update(130, 300, 0, pool);
  pool.update(0.01);
  assert.equal(pool.mesh.count, 22);
  assert.equal(p.group.visible, false);
  p.update(300, 300, 0, pool);
  assert.equal(p.group.scale.x, 0);
  p.update(700, 300, 0, pool);
  assert.equal(p.group.scale.x, 1);
  pool.update(2);
  assert.equal(pool.mesh.count, 0);
});
test('particle budget and cleanup include instancing buffers', () => {
  const p = pickup(),
    pool = new Sparks();
  p.group.add(pool.mesh);
  pool.burst(0, 0, 1, [0xffffff], 400);
  pool.update(0.01);
  assert.equal(pool.mesh.count, 128);
  let freed = 0;
  for (const r of [pool.mesh, pool.mesh.geometry, pool.mesh.material])
    r.addEventListener('dispose', () => freed++);
  release(p.group);
  assert.equal(freed, 3);
  assert.equal(p.group.children.length, 0);
});
