import test from 'node:test';
import assert from 'node:assert/strict';
import { multiplayerURL } from '../src/lib/multiplayer.ts';
const page = 'https://game.example/race?room=private';
test('same-origin defaults include LAN ports and strip invite data', () => {
  assert.equal(multiplayerURL(page, ''), 'wss://game.example/multiplayer');
  assert.equal(
    multiplayerURL('http://192.168.1.2:5173/game'),
    'ws://192.168.1.2:5173/multiplayer',
  );
});
test('explicit WSS endpoint is validated before opening a socket', () => {
  const url = 'wss://backend.example/multiplayer';
  assert.equal(multiplayerURL(page, ' ' + url + ' '), url);
  assert.equal(
    multiplayerURL('http://localhost:5173', 'ws://localhost:3000/multiplayer'),
    'ws://localhost:3000/multiplayer',
  );
  for (const bad of [
    'ws://backend.example/multiplayer',
    'https://backend.example/multiplayer',
    '/multiplayer',
    'bad',
    'wss://',
    'wss://user:pass@game.example/multiplayer',
    url + '#secret',
    url + '?key=test',
    'wss://backend.example/wrong',
  ])
    assert.throws(() => multiplayerURL(page, bad));
});

import { RoomClient } from '../src/lib/multiplayer.ts';
function stalled(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const sockets = [];
  const previous = {
    window: globalThis.window,
    WebSocket: globalThis.WebSocket,
  };
  globalThis.window = { location: { href: page } };
  globalThis.WebSocket = class {
    constructor() {
      sockets.push(this);
    }
    send() {}
    close() {
      this.onclose?.();
    }
  };
  const client = new RoomClient();
  client.updateLocal({
    lng: 35,
    lat: 38,
    heading: 0,
    speed: 0,
    wheelAngle: 0,
    braking: false,
  });
  t.after(() => {
    client.leave();
    Object.assign(globalThis, previous);
  });
  return { client, sockets };
}
test('cold start has one bounded wait and ignores late sockets', (t) => {
  const { client, sockets } = stalled(t);
  client.create('A', 'local');
  client.create('A', 'local');
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(4100);
  assert.match(client.getSnapshot().notice, /uyanıyor/);
  t.mock.timers.tick(71000);
  assert.match(client.getSnapshot().error, /zaman aşımı/);
  sockets[0].onopen();
  client.create('A', 'local');
  assert.equal(sockets.length, 2);
  client.leave();
  t.mock.timers.tick(80000);
  assert.equal(client.getSnapshot().status, 'offline');
});
test('handshake backoff stops and race connections never recreate a lost seat', (t) => {
  const { client, sockets } = stalled(t);
  client.create('A', 'testnet');
  for (const delay of [2000, 4000, 8000, 16000, 32000]) {
    sockets.at(-1).close();
    t.mock.timers.tick(delay);
  }
  sockets.at(-1).close();
  assert.equal(client.getSnapshot().status, 'error');
  assert.equal(sockets.length, 6);
  client.create('A', 'testnet');
  const socket = sockets.at(-1);
  socket.onopen();
  socket.onmessage({
    data: JSON.stringify({
      type: 'welcome',
      room: 'ABCDEF12',
      id: '1',
      players: [],
    }),
  });
  socket.close();
  t.mock.timers.tick(90000);
  assert.equal(sockets.length, 7);
  assert.match(client.getSnapshot().error, /kesildi/);
});
