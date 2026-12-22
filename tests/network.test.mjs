import { planFor, presets, cost } from '../src/race/strategy/model.ts';
import { cost as serverCost } from '../server/strategy.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createGameServer } from '../server/index.mjs';
import { RoomClient } from '../src/lib/multiplayer.ts';
import { Network } from '../src/race/network.ts';
import { pose, point } from '../src/race/track.ts';
import { validGrid } from '../src/race/round.ts';

async function until(fn) {
  for (let i = 0; i < 300; i++) {
    if (fn()) return;
    await delay(20);
  }
  throw Error(String(fn));
}
const state = (d) => ({
  ...pose(point(d)),
  speed: 0,
  wheelAngle: 0,
  braking: false,
});
test('two independent RoomClients race through all six gates and rematch', async (t) => {
  const { server, multiplayer } = createGameServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  globalThis.window = {
    location: { href: 'http://127.0.0.1:' + server.address().port },
  };
  const links = ['a', 'b'].map((name) => {
    const client = new RoomClient();
    client.updateLocal(state(0));
    const link = new Network(client, 'local', name);
    t.after(() => {
      link.close();
      client.leave();
    });
    return link;
  });
  t.after(() => {
    multiplayer.close();
    server.close();
    delete globalThis.window;
  });
  const [a, b] = links;
  a.client.create('a', 'local');
  await until(() => a.lobby);
  const code = a.client.getSnapshot().room;
  b.client.join('b', code, 'local');
  await until(() => links.every((l) => l.count === 2));
  a.prepare(true, planFor(presets.SPEEDSTER));
  b.prepare(true, planFor(presets.SABOTEUR));
  await until(() => a.lobby.players.every((p) => p.ready));
  a.lock();
  await until(() =>
    links.every((l) => l.lobby.players.every((p) => p.committed)),
  );
  await until(() => links.every((l) => l.read().layout));
  const grid = a.read().layout;
  assert.equal(grid.strategies[a.id].engine,2);
  assert.equal(grid.mkrBalances[a.id],0);
  assert.equal(grid.strategies[b.id].bombs,2);
  assert.deepEqual(grid.placements, b.read().layout.placements);
  assert.deepEqual(grid.balances, b.read().layout.balances);
  assert.ok(Math.abs(grid.startsAtMs - b.read().layout.startsAtMs) < 100);
  assert.equal(
    validGrid(
      { ...a.lobby, phase: 'resolving' },
      { ...grid, trackHash: 'bad' },
    ),
    false,
  );
  const cars = links.map((l) => ({ ...l.client.getLocal() }));
  const sessions = links.map((l, i) => l.session(l.read().layout, cars[i]));
  await until(() => sessions.every((s) => s.read().next === 1));
  for (let d = 25; d <= 250; d += 25) {
    await delay(210);
    links.forEach((l, i) =>
      l.client.updateLocal(Object.assign(cars[i], state(d))),
    );
    await delay(125);
    if (d === 25) {
      sessions.forEach((s, i) => s.move(cars[i], Date.now()));
      await until(() => sessions.every((s) => s.kit.available[0] > Date.now()));
      const owners = sessions.filter((s) => s.kit.read(Date.now()).item);
      assert.equal(owners.length, 1);
      // The box is random. A second shield cannot be raised over the first.
      const shielded = owners[0] === sessions[1] && owners[0].kit.read(Date.now()).item.kind === 'shield';
      owners[0].kit.key('KeyF');
      await until(() => owners[0].kit.read(Date.now()).used === 1);
      sessions[1].kit.key('Digit2');
      if (!shielded) await until(() => sessions[1].kit.read(Date.now()).stock.shields === 0);
      sessions[0].kit.key('ShiftLeft');
      await until(
        () =>
          sessions[0].kit.read(Date.now()).energy === grid.balances[a.id] - 15,
      );
    }
    if (d === 200) await until(() => sessions.every((s) => s.read().next === 5));
    if (d === 200)
      for (const s of sessions) {
        assert.equal(s.read().next, 5);
        assert.equal(s.read().finish, 0);
      }
  }
  await until(() => links.every((l) => l.read().results));
  assert.deepEqual(a.read().results, b.read().results);
  for (const s of sessions) {
    assert.equal(s.read().next, 6);
    assert.ok(s.read().finish);
    s.close();
  }
  a.send('rematch');
  await until(() =>
    links.every(
      (l) => l.lobby.roundId === 1 && l.count === 2 && !l.read().layout,
    ),
  );
  b.client.leave();
  await until(() => a.count === 1);
});

test('invalid layouts cannot release the grid and testnet never signs for another contract', async () => {
  const {
    default: { lobby, layoutLocal: g },
  } = await import('../server/race-examples.json', { with: { type: 'json' } });
  const l = { ...lobby, phase: 'resolving' };
  assert.equal(validGrid(l, g), true);
  for (const patch of [
    { mode: 'testnet' },
    { trackHash: 'bad' },
    { roundId: 1 },
    { balances: { A: 100, B: 85 } },
    { placements: [g.placements[0], g.placements[0]] },
  ]) {
    assert.equal(validGrid(l, { ...g, ...patch }), false);
  }
  const { connectWallet } = await import('../contracts/browser.mjs');
  await assert.rejects(
    connectWallet(
      {},
      '0x' + '11'.repeat(20),
      { contract: '0x' + '22'.repeat(20) },
      'A',
    ),
    /eşleşmiyor/,
  );
});

test('the adapter drops replayed, stale and non-target impacts and refuses a local lobby in testnet', async () => {
  const {
    default: { lobby, layoutLocal },
  } = await import('../server/race-examples.json', { with: { type: 'json' } });
  let receive;
  const client = {
    listenRace(fn) {
      receive = fn;
      return () => {};
    },
    getSnapshot: () => ({ id: 'A', peers: [] }),
  };
  const chain = new Network(client, 'testnet', 'A');
  receive(lobby);
  assert.equal(chain.lobby, undefined);
  assert.equal(chain.mode, 'testnet');
  assert.ok(chain.read().error);
  chain.close();
  const link = new Network(client, 'local', 'A');
  receive({ ...lobby, serverNowMs: Date.now() });
  const car = { speed: 100 };
  const s = link.session(layoutLocal, car);
  const hit = {
    type: 'race:effect',
    eventId: 'hit',
    roundId: 0,
    targetId: 'A',
    effect: 'bomb',
    endsAtMs: Date.now() + 1500,
  };
  receive({ ...hit, targetId: 'B', eventId: 'other' });
  receive({ ...hit, roundId: 2 });
  assert.equal(car.speed, 100);
  receive(hit);
  receive(hit);
  assert.equal(car.speed, 38);
  s.close();
  receive({ ...hit, eventId: 'late' });
  assert.equal(car.speed, 38);
  link.close();
});

test('all four garage presets agree with the server budget',()=>{
  for (const preset of Object.values(presets)) {
    assert.equal(serverCost(preset),cost(preset));
    assert.ok(cost(preset)<=200);
  }
});
