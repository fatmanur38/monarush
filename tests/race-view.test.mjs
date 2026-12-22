import track from '../server/track.json' with { type: 'json' };
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoadNetwork } from '../src/lib/roads.ts';
import district from '../public/kayseri-centre.json' with { type: 'json' };
import {
  gates,
  boxes,
  slots,
  pose,
  point,
  crosses,
} from '../src/race/track.ts';
test('Meydan centreline, gates, boxes and slots stay inside road boundaries', () => {
  const roads = new RoadNetwork(district);
  for (const p of [
    ...Array.from({ length: track.gates.at(-1) + 1 }, (_, i) => point(i)),
    ...[0, -4.5].flatMap(d => [point(d, -1.15), point(d, 1.15)]),
    ...gates,
    ...slots,
    ...boxes,
  ]) {
    const { lng, lat } = pose(p);
    roads.maybeRefresh(null, lng, lat);
    assert.ok(!roads.edge(lng, lat));
  }
});
test('gate requires a forward crossing inside its posts', () => {
  const a = { along: -5, side: 1 },
    b = { along: 6, side: 2 };
  assert.ok(crosses(a, b));
  assert.ok(!crosses(b, a));
  assert.ok(!crosses(a, a));
  assert.ok(!crosses({ ...a, side: 7 }, b, 3.7));
  assert.ok(crosses({ ...a, side: 7 }, b));
  assert.ok(!crosses({ ...a, side: 9 }, b));
});

import { drive, stopped } from '../src/lib/drivePhysics.ts';
import { Obstacles } from '../src/lib/obstacles.ts';
import { relative } from '../src/race/track.ts';
test('a real throttle run clears the four checkpoints and finish in order', () => {
  const roads = new RoadNetwork(district);
  const obstacles = new Obstacles(roads, district);
  const s = { ...stopped(), ...pose(gates[0]) };
  let next = 1;
  const picked = [],
    passed = [];
  const kit = equipment(
    {
      id: 'solo',
      listen: () => () => {},
      send: (e) => {
        if (e.effect === 'taken') picked.push(e.boxId);
      },
    },
    { placements: [], balances: { solo: 100 } },
    s,
  );
  const dt = 1 / 120;
  for (let tick = 0; tick < 3600 && next < gates.length; tick++) {
    const prev = { ...s };
    const before = relative(s, gates[next]);
    roads.maybeRefresh(null, s.lng, s.lat);
    const progress = (next-1)*50 + 50 + before.along;
    const target = point(progress + 9);
    const local = relative(s, {...target,heading:s.heading});
    const steer = Math.max(-1,Math.min(1,local.side * 0.24));
    drive(s, { throttle: s.speed < 12, brake: false, steer, handbrake: false }, dt);
    s.lng +=
      (s.speed * dt * Math.sin(s.heading - s.slip)) /
      (111320 * Math.cos((s.lat * Math.PI) / 180));
    s.lat += (s.speed * dt * Math.cos(s.heading - s.slip)) / 111320;
    obstacles.maybeRefresh(null, s.lng, s.lat);
    assert.equal(obstacles.resolve(s.lng, s.lat, s.heading), null);
    const now = Date.now();
    kit.move(prev, now);
    if (kit.read(now).item) kit.key('KeyF');
    if (crosses(before, relative(s, gates[next]))) passed.push(++next);
  }
  assert.equal(next, gates.length);
  assert.deepEqual(passed, [2, 3, 4, 5, 6]);
  assert.deepEqual(picked, [0, 1, 2]);
});

import { equipment } from '../src/race/effects/items.ts';
import { mockLayout } from '../src/race/local.ts';
test('fallback avoids a duplicate slot and charges accepted choices', () => {
  const plan = { primarySlot: 4, fallbackSlot: 11, trapType: 2 };
  const { placements, balances } = mockLayout([
    ['a', plan],
    ['b', plan],
  ]);
  assert.deepEqual(
    placements.map((t) => t.slotId),
    [4, 11],
  );
  assert.deepEqual(balances, { a: 85, b: 85 });
});
test('shield absorbs one mine, own mine slows, nitro cannot overdraft', () => {
  const s = { ...stopped(), speed: 30 };
  const link = { id: 'a', listen: () => () => {}, send: () => {} };
  const layout = {
    balances: { a: 15 },
    placements: [
      { trapType: 1, slotId: 4 },
      { trapType: 1, slotId: 7 },
    ],
  };
  const kit = equipment(link, layout, s);
  const now = Date.now();
  function pass(d) {
    Object.assign(s, pose(point(d + 1)));
    kit.move(pose(point(d - 1)), now);
  }
  pass(track.boxes[0]);
  assert.equal(kit.read(now).item, 'Kalkan');
  kit.key('KeyF');
  pass(track.gates[1]);
  assert.equal(kit.read(now).shield, false);
  assert.equal(s.speed, 30);
  pass(track.gates[2]);
  assert.ok(s.speed < 15);
  kit.key('ShiftLeft');
  kit.key('ShiftRight');
  assert.equal(kit.read(now).energy, 0);
  assert.ok(kit.read(now).boost);
});
test('only one driver receives the shared crate', () => {
  const players = {};
  function driver(id, peer) {
    const state = { ...stopped(), ...pose(point(track.boxes[0] + 1)) };
    const kit = equipment(
      {
        id,
        peer,
        listen: (fn) => {
          players[id] = fn;
        },
        send: (e) => players[peer](e),
      },
      { balances: { a: 90, b: 90 }, placements: [] },
      state,
    );
    return kit;
  }
  const a = driver('a', 'b'),
    b = driver('b', 'a');
  for (const k of [b, a]) k.move(pose(point(track.boxes[0] - 1)), Date.now());
  assert.equal(a.read(Date.now()).item, '');
  assert.equal(b.read(Date.now()).item, 'Kalkan');
});

test('server projection recovers signed offsets, gate and box distances', () => {
  function check(p, d, offset = 0) {
    const {along,side} = relative(pose(p),point(d));
    assert.ok(Math.abs(along)<1e-7);
    assert.ok(Math.abs(side-offset)<1e-7);
  }
  gates.forEach((p, i) => check(p, track.gates[i]));
  boxes.forEach((p, i) => check(p, track.boxes[i]));
  assert.deepEqual(
    slots.map((p) => p.slotId),
    Array.from({ length: 12 }, (_, i) => i + 3),
  );
  for (const p of slots) {
    assert.equal(p.slotId, 3 * (p.gateId - 1) + p.area);
    check(p, track.gates[p.gateId - 1], track.offsets[p.area]);
    assert.equal(p.label, p.gateId + ' · ' + ['Sağ', 'Orta', 'Sol'][p.area]);
  }
});
test('gate and pickup bounds match server metres', () => {
  for (const side of [5, -5])
    assert.ok(crosses({ along: -1, side }, { along: 1, side }));
  assert.ok(!crosses({ along: -1, side: 5.01 }, { along: 1, side: 5.01 }));
  for (const offset of [-6.1, -5.9, 5.9, 6.1]) {
    const s = { ...stopped(), ...pose(point(track.boxes[1], offset)) };
    const kit = equipment(
      { id: 'a', listen: () => () => {}, send: () => {} },
      { placements: [], balances: { a: 100 } },
      s,
    );
    kit.move(s, Date.now());
    assert.equal(
      kit.read(Date.now()).item,
      Math.abs(offset) < 6 ? 'Bomba' : '',
    );
  }
});

import { localAdapter } from '../src/race/local.ts';
test(
  'BroadcastChannel peers agree on numeric slots and a shared start',
  { timeout: 4000 },
  async (t) => {
    const room = crypto.randomUUID();
    const drivers = [
      localAdapter(room, 'A', 'B'),
      localAdapter(room, 'B', 'A'),
    ];
    const plan = { trapType: 3, primarySlot: 14, fallbackSlot: 3 };
    const layouts = await Promise.all(
      drivers.map(
        (driver) =>
          new Promise((resolve) => {
            const off = driver.prepare(true, plan, () => {}, resolve);
            t.after(() => {
              off();
              driver.close();
            });
          }),
      ),
    );
    assert.deepEqual(layouts[0], layouts[1]);
    assert.deepEqual(layouts[0].placements, [
      { playerId: 'A', trapType: 3, slotId: 14, primary: true },
      { playerId: 'B', trapType: 3, slotId: 3, primary: false },
    ]);
    assert.deepEqual(layouts[0].balances, { A: 80, B: 80 });
  },
);

test('session refuses skipped gates and finishes only on the last forward crossing', () => {
  const driver = localAdapter('', 'solo', '');
  const state = { ...stopped(), ...pose(driver.spawn) };
  const session = driver.session(
    { placements: [], balances: { solo: 100 }, startsAtMs: 1000 },
    state,
  );
  function pass(d, now) {
    const prev = { ...state, ...pose(point(d - 1)) };
    Object.assign(state, pose(point(d + 1)));
    session.move(prev, now);
    return session.read(now);
  }
  assert.equal(pass(track.gates.at(-1), 1100).next, 1);
  for (let i = 1; i < track.gates.length; i++) {
    const result = pass(track.gates[i], 1000 + i * 1000);
    assert.equal(result.next, i + 1);
    assert.equal(result.finish, i === track.gates.length - 1 ? 5000 : 0);
  }
  session.close();
  driver.close();
});
