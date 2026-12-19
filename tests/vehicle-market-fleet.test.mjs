import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, models, freeModel } from '../src/market/vehicles/catalog.ts';
import { createGarage } from '../src/lib/vehicleOwnership.ts';
import { createVehicleOwnership } from '../server/vehicleOwnership.mjs';
import { cleanState } from '../server/rooms.mjs';
import { readFileSync, existsSync } from 'node:fs';

test('six distinct models unlock without wallet or chain reads', () => {
  const garage = createGarage('');
  const access = createVehicleOwnership();
  assert.equal(models.length, 6);
  assert.equal(models.find((m) => m.modelKey === 'beetle')?.plate, '34 FE 397');
  assert.equal(new Set(catalog.map((v) => v.vehicleId)).size, catalog.length);
  assert.equal(new Set(catalog.map((v) => v.modelKey)).size, catalog.length);
  for (const { vehicleId, modelKey } of models) {
    assert.ok(garage.select(vehicleId, () => assert.fail()));
    assert.ok(access.canUse({}, modelKey));
  }
  assert.equal(garage.canUse(1), false);
  assert.equal(garage.canUse(100), false);
  assert.equal(freeModel('linea'), false);
});
test('position packets keep known fleet models and drop unknown keys', () => {
  const state = { lng: 35, lat: 38, heading: 0, speed: 1, wheelAngle: 0 };
  for (const { modelKey } of models)
    assert.equal(cleanState({ ...state, vehicle: modelKey }).vehicle, modelKey);
  for (const value of ['toString', 'other', {}, null])
    assert.equal(cleanState({ ...state, vehicle: value }).vehicle, undefined);
});
test('fleet GLBs are self-contained and optimized for the web', () => {
  for (const { modelKey } of models) {
    const local = modelKey === 'isuzu';
    const file =
      'src/market/vehicles/models/' +
      modelKey +
      (local ? '.local' : '') +
      '.glb';
    if (local && !existsSync(file)) continue;
    const bytes = readFileSync(file);
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    assert.equal(bytes.readUInt32LE(8), bytes.length);
    const data = JSON.parse(
      bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)),
    );
    assert.ok(data.meshes.length);
    assert.ok(data.extensionsRequired.includes('EXT_meshopt_compression'));
    assert.ok(
      [...data.buffers, ...(data.images ?? [])].every((ref) => !ref.uri),
    );
  }
});

test(
  'two sockets share fleet models on join and live changes',
  { timeout: 5000 },
  async (t) => {
    const { createServer } = await import('node:http');
    const { once } = await import('node:events');
    const { WebSocket } = await import('ws');
    const { attachRooms } = await import('../server/rooms.mjs');
    const server = createServer();
    const rooms = attachRooms(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'ws://127.0.0.1:' + server.address().port + '/multiplayer';
    const a = new WebSocket(url),
      b = new WebSocket(url);
    t.after(() => {
      a.terminate();
      b.terminate();
      rooms.close();
      server.close();
    });
    await Promise.all([once(a, 'open'), once(b, 'open')]);
    const pose = (vehicle) => ({
      vehicle,
      lng: 35,
      lat: 38,
      heading: 0,
      speed: 1,
      wheelAngle: 0,
    });
    async function send(sender, receiver, message) {
      const reply = once(receiver, 'message');
      sender.send(JSON.stringify(message));
      return JSON.parse((await reply)[0]);
    }
    const { room } = await send(a, a, {
      type: 'join',
      name: 'A',
      create: true,
      state: pose('tipo'),
    });
    const guest = await send(b, b, {
      type: 'join',
      name: 'B',
      room,
      state: pose('clio'),
    });
    assert.equal(
      guest.players.find((p) => p.name === 'A').state.vehicle,
      'tipo',
    );
    assert.equal(guest.spawn.vehicle, 'clio');
    for (const { modelKey } of models) {
      const result = await send(a, b, { type: 'state', state: pose(modelKey) });
      assert.equal(result.state.vehicle, modelKey);
    }
  },
);
