import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { WebSocket } from 'ws';
import { attachRooms } from '../server/rooms.mjs';

test('upgrade allows same origin and exact trusted origins, never wildcards or suffixes', async (t) => {
  const server = createServer();
  const old = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS =
    'https://monarush.vercel.app, http://localhost:5173, *, https://*.vercel.app';
  const relay = attachRooms(server);
  if (old === undefined) delete process.env.ALLOWED_ORIGINS;
  else process.env.ALLOWED_ORIGINS = old;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    relay.close();
    server.close();
  });
  const host = '127.0.0.1:' + server.address().port;
  async function status(origin, headers = {}) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket('ws://' + host + '/multiplayer', {
        origin,
        headers,
        handshakeTimeout: 2000,
      });
      ws.on('error', reject);
      ws.on('upgrade', (res) => resolve(res.statusCode));
      ws.on('open', () => ws.close());
      ws.on('unexpected-response', (_, res) => {
        res.resume();
        resolve(res.statusCode);
      });
    });
  }
  assert.equal(await status('http://' + host), 101);
  assert.equal(
    await status('https://' + host, { 'x-forwarded-proto': 'https' }),
    101,
  );
  for (const origin of ['https://monarush.vercel.app', 'http://localhost:5173'])
    assert.equal(await status(origin), 101);
  for (const origin of [
    'null',
    'https://other.vercel.app',
    'https://monarush.vercel.app.evil.test',
    'https://monarush.vercel.app:444',
    'http://monarush.vercel.app',
    'https://monarush.vercel.app/path',
    'https://x@monarush.vercel.app',
    'https://' + host,
  ])
    assert.equal(await status(origin), 403, origin);
});
