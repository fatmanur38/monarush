import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms.mjs'
import { Race } from '../server/race.mjs'
import { hash, trackHash } from '../server/chaos.mjs'
import track from '../server/track.json' with { type: 'json' }

test('race room admits four sockets, rejects fifth and locks seats', async (t) => {
  const server = createServer(),
    relay = attachRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    relay.close()
    server.close()
  })
  let room
  for (let i = 0; i < 5; i++) {
    const ws = new WebSocket(
      'ws://127.0.0.1:' + server.address().port + '/multiplayer',
    )
    await once(ws, 'open')
    ws.send(
      JSON.stringify({
        type: 'join',
        name: 'driver',
        create: !i,
        race: true,
        room,
        state: { lng: 35, lat: 38, speed: 0, wheelAngle: 0, heading: 0 },
      }),
    )
    const m = JSON.parse((await once(ws, 'message'))[0])
    if (i === 4) assert.match(m.message, /dolu/)
    else {
      room = m.room
      assert.equal(m.players.length, i + 1)
    }
  }
})
function pose(x) {
  return {
    lng:
      35.5 + (295 + x * 0.9347) / (111320 * Math.cos((38.725 * Math.PI) / 180)),
    lat: 38.725 + (115 + x * 0.3555) / 111320,
  }
}
function fixture() {
  let now = 1000,
    i = 0
  const ids = ['A', 'B'],
    events = []
  const r = new Race(
    new Map(ids.map((id) => [id, {}])),
    (m) => events.push(m),
    () => now,
  )
  const send = (id, type, data = {}) =>
    r.handle(id, {
      type: 'race:' + type,
      version: 1,
      eventId: String(++i),
      roundId: 0,
      ...data,
    })
  const step = (ms) => {
    now += ms
    r.tick()
  }
  for (const id of ids) {
    r.join(id)
    send(id, 'ready', { ready: true, trackId: track.trackId })
  }
  send('B', 'lock')
  assert.equal(r.phase, 'lobby')
  send('A', 'lock')
  const salt = '0x' + 'ab'.repeat(32)
  for (const id of ids)
    send(id, 'commit', {
      digest: hash([0, trackHash, id, 1, id === 'A' ? 4 : 6, 8, salt]),
    })
  step(20000)
  function start() {
    for (const id of ids)
      send(id, 'reveal', {
        salt,
        trapType: 1,
        primarySlot: id === 'A' ? 4 : 6,
        fallbackSlot: 8,
      })
    for (const id of ids) send(id, 'ack', { trackHash })
    assert.equal(r.phase, 'countdown')
    step(3000)
    for (const id of ids) r.pose(id, pose(0))
  }
  return { r, send, step, start, events }
}
test('expired reveals cancel and old events cannot ready rematch', () => {
  const { r, send, step } = fixture()
  step(10000)
  assert.equal(r.phase, 'finished')
  send('A', 'rematch')
  send('A', 'ready', { ready: true, trackId: track.trackId })
  assert.equal(r.roundId, 1)
  assert.equal(r.seats.get('A').ready, false)
})
test('single pickup, replay, shield, nitro and disconnect', () => {
  const { r, send, step, start, events } = fixture()
  start()
  const a = r.seats.get('A'),
    b = r.seats.get('B')
  send('B', 'pickup', { boxId: 0 })
  assert.equal(b.item, undefined)
  step(200)
  for (const id of ['A', 'B']) {
    r.pose(id, pose(25))
    send(id, 'pickup', { boxId: 0, playerId: 'B' })
  }
  assert.ok(a.item)
  assert.equal(b.item, undefined)
  a.item.kind = 'shield'
  send('A', 'use', { itemId: a.item.itemId })
  for (let i = 0; i < 8; i++) {
    step(5000)
    r.pose('A', pose(25))
    send('A', 'use', { itemId: 'nitro', energy: 999, eventId: 'same' })
    if (i === 1) assert.equal(a.energy, 75)
    if (i >= 2) send('A', 'use', { itemId: 'nitro' })
  }
  assert.equal(a.energy, 0)
  r.effect('B', a, 'bomb', 1500)
  assert.equal(events.at(-1).effect, 'absorbed')
  assert.equal(a.shield, false)
  r.leave('B')
  assert.equal(r.phase, 'racing')
})
test('ordered movement finishes two drivers, rejects teleport and self mine hits', () => {
  const { r, send, step, start, events } = fixture()
  start()
  send('B', 'finish', { elapsedMs: 1 })
  assert.equal(r.pose('A', pose(250)), false)
  for (let x = 25; x <= 275; x += 25) {
    step(250)
    for (const id of ['A', 'B']) r.pose(id, pose(x))
  }
  assert.ok(
    events.some(
      (m) => m.effect === 'mine' && m.actorId === 'A' && m.targetId === 'A',
    ),
  )
  assert.deepEqual(
    events.at(-1).standings.map((s) => s.playerId),
    ['A', 'B'],
  )
})
