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

import { Feed, register, sources } from '../src/race/effects/feed.ts';
import { hazard } from '../src/race/effects/hazards.ts';
test('confirmed hits filter player, clock, round and event id and release listeners', () => {
  const subscriptions = new Set();
  const map = {};
  const source = {
    room: {
      getSnapshot: () => ({ id: 'local' }),
      listenRace: (fn) => {
        subscriptions.add(fn);
        return () => subscriptions.delete(fn);
      },
    },
  };
  const send = (p) => subscriptions.forEach((fn) => fn(p));
  const off = register(map, source);
  send({ type: 'race:start', roundId: 3, serverNowMs: Date.now() - 2000 });
  const feed = new Feed(),
    hits = [];
  feed.connect(
    source,
    (k) => hits.push(k),
    () => {},
  );
  const p = {
    type: 'race:effect',
    effect: 'mine',
    eventId: '1',
    roundId: 3,
    targetId: 'local',
    endsAtMs: Date.now() - 1000,
  };
  send({ ...p, roundId: 2 });
  send({ ...p, targetId: 'peer' });
  send({ ...p, endsAtMs: 0 });
  assert.deepEqual(hits, []);
  send(p);
  send(p);
  assert.deepEqual(hits, ['mine']);
  feed.close();
  off();
  assert.equal(subscriptions.size, 0);
  assert.equal(sources.has(map), false);
});
test('barrier recoils only briefly, invisible traps stay hidden', () => {
  const h = hazard('Bariyer');
  h.impact(new Sparks(), 0);
  h.update(true, 120);
  assert.ok(h.group.children[0].rotation.x < 0);
  h.update(false, 600);
  assert.equal(h.group.children[0].rotation.x, 0);
  assert.equal(h.group.visible, false);
});
