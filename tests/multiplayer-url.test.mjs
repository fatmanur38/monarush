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
