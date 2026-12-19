import test from 'node:test';
import assert from 'node:assert/strict';
import { pickup } from '../src/race/effects/pickups.ts';
import { Sparks, release } from '../src/race/effects/visuals.ts';
import { Feed, register, sources } from '../src/race/effects/feed.ts';
import { hazard } from '../src/race/effects/hazards.ts';
import { power } from '../src/race/effects/power.ts';
import { Vector3 } from 'three';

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

test('power fades, respects the exhaust side and never ignites from speed alone', () => {
  const fx = power(),
    pool = new Sparks(),
    [jet, shield] = fx.root.children;
  const source = { driver: { heading: 0, speed: 40 }, vehicle: () => 'rio' };
  const step = (boost, shield, dt = 0.016) =>
    fx.update(
      source,
      { boost, shield },
      new Vector3(),
      new Vector3(0, -6, 3),
      pool,
      100,
      dt,
    );
  step(false, false);
  assert.equal(jet.visible, false);
  assert.equal(shield.visible, false);
  step(true, true);
  assert.ok(jet.position.x > 0 && jet.visible && shield.visible);
  source.vehicle = () => 'linea';
  fx.absorb();
  step(false, false);
  assert.ok(
    jet.position.x < 0 &&
      jet.visible &&
      shield.material.uniforms.flash.value > 0,
  );
  for (let i = 0; i < 10; i++) step(false, false, 0.05);
  assert.equal(jet.visible, false);
  assert.equal(shield.visible, false);
  step(true, true);
  step(false, false, 3);
  assert.equal(jet.visible, false);
  assert.equal(shield.visible, false);
});
test('only personal forward progress celebrates once, replay starts fresh', () => {
  const feed = new Feed(),
    events = [];
  let emit;
  const room = {
    getSnapshot: () => ({ id: 'me' }),
    listenRace: (f) => {
      emit = f;
      return () => {
        emit = null;
      };
    },
  };
  const mount = () =>
    feed.connect(
      { room, round: 2 },
      () => {},
      (n) => events.push(n),
    );
  mount();
  const finish = {
    type: 'race:progress',
    eventId: 'fin',
    roundId: 2,
    playerId: 'me',
    nextGate: 7,
  };
  emit({ ...finish, playerId: 'other' });
  emit(finish);
  emit({ ...finish, eventId: 'again' });
  emit({ ...finish, nextGate: 3, eventId: 'late' });
  assert.deepEqual(events, [6]);
  feed.close();
  assert.equal(feed.next, 1);
  assert.equal(emit, null);
  mount();
  emit(finish);
  assert.deepEqual(events, [6, 6]);
  feed.close();
});
test('slow frames reduce burst density and idle pools wake again after a tab gap', () => {
  const pool = new Sparks();
  for (let i = 0; i < 8; i++) pool.update(0.05);
  assert.equal(pool.mesh.visible, false);
  pool.burst(0, 0, 1, [0xffffff], 20);
  pool.update(0.016);
  assert.equal(pool.mesh.count, 9);
  pool.update(6);
  assert.equal(pool.mesh.visible, false);
  for (let i = 0; i < 40; i++) pool.update(0.016);
  pool.burst(0, 0, 1, [0xffffff], 20);
  pool.update(0.016);
  assert.equal(pool.mesh.count, 20);
});
