import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms.mjs'
import { Race } from '../server/race.mjs'
import { hash, trackHash } from '../server/chaos.mjs'
import track from '../server/track.json' with { type: 'json' }

test('race room admits ten sockets, rejects the next and locks seats', async (t) => {
  const server = createServer(),
    relay = attachRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    relay.close()
    server.close()
  })
  let room
  for (let i = 0; i < 11; i++) {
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
    if (i === 10) assert.match(m.message, /dolu/)
    else {
      room = m.room
      assert.equal(m.players.length, i + 1)
    }
  }
})
import { point, pose as world } from '../src/race/track.ts'
function pose(x) {
  return world(point(x))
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
  function start(initial = 0) {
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
    if (initial !== null) for (const id of ids) r.pose(id, pose(initial))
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

test('chain room requires authenticated seats, matching round and verified layout before ack', async () => {
  let now = 1000,
    seq = 0
  const events = [],
    ids = ['A', 'B']
  const race = new Race(
    new Map(ids.map((id) => [id, {}])),
    (m) => events.push(m),
    () => now,
  )
  const api = {
    authenticate: async (_, wallet) => wallet,
    receipt: async (tx) => ({ roundId: tx.endsWith('0') ? 8n : 7n }),
    read: async () => ({
      participants: ids,
      trackHash,
      rulesVersion: 1,
      commitDeadline: 21n,
      revealDeadline: 31n,
      status: now < 21000 ? 1 : 2,
      revealedChoices: ids.map(() => ({ trapType: 1, primarySlot: 3 })),
      resolvedLayout: [
        { slot: 3, energy: 90 },
        { slot: 5, energy: 90 },
      ],
    }),
  }
  race.loadChain = async () => api
  const send = (id, type, data = {}) =>
    race.handle(id, {
      type: 'race:' + type,
      version: 1,
      eventId: String(++seq),
      roundId: 0,
      ...data,
    })
  const txHash = '0x' + '11'.repeat(32)
  for (const id of ids) {
    race.join(id)
    await send(id, 'wallet', { wallet: id })
    send(id, 'ready', { ready: true, trackId: track.trackId })
  }
  await send('A', 'lock', { txHash })
  assert.equal(race.chainRoundId, 7)
  send('A', 'commit', { digest: txHash })
  assert.equal(race.seats.get('A').digest, undefined)
  now = 21000
  race.tick()
  now = 31000
  race.tick()
  await send('B', 'resolved', { txHash: '0x' + '00'.repeat(32) })
  for (const id of ids) send(id, 'ack', { trackHash })
  assert.equal(race.phase, 'resolving')
  assert.equal(race.layout, null)
  await send('B', 'resolved', { txHash })
  assert.equal(events.at(-1).mode, 'testnet')
  for (const id of ids) send(id, 'ack', { trackHash })
  assert.equal(race.phase, 'countdown')
})

for (const offset of [-1, -1e-7, 0, 1e-7, 0.1, 1, 4]) {
  test(`first accepted pose at ${offset} m counts start exactly once`, () => {
    const { start, r, step, events } = fixture()
    start(offset)
    assert.equal(r.seats.get('A').nextGate, 2)
    for (let x = 25; x <= 275; x += 25) {
      step(250)
      for (const id of ['A', 'B']) r.pose(id, pose(x))
    }
    assert.deepEqual(
      events.filter(e => e.type === 'race:progress' && e.playerId === 'A')
        .map(e => e.nextGate),
      [2, 3, 4, 5, 6, 7],
    )
    assert.equal(events.at(-1).reason, 'complete')
  })
}

test('start tolerance never bypasses credit, spawn radius, gate width or order', () => {
  const { start, r, step, events } = fixture()
  start(null)
  const a = r.seats.get('A')
  assert.equal(r.pose('A', pose(7)), false) // only 5 m of initial credit
  step(1000)
  for (const x of [9, 50, 250]) assert.equal(r.pose('A', pose(x)), false)
  const wide = world(point(1,6))
  assert.equal(r.pose('A', wide), false)
  assert.equal(a.pos, undefined)
  assert.equal(a.nextGate, 1)
  assert.equal(r.pose('A', pose(7)), true)
  assert.equal(r.pose('A', pose(55)), false)
  step(1000)
  assert.equal(r.pose('A', pose(102)), false)
  assert.equal(a.nextGate, 2)
  assert.equal(r.pose('A', pose(48)), true)
  step(100)
  assert.equal(r.pose('A', pose(51)), true)
  assert.equal(a.nextGate, 3)
  assert.equal(events.filter(e => e.type === 'race:progress').length, 2)
})

test('testnet verification failure stays in testnet and never runs the local solver', async () => {
  const events = []
  const race = new Race(new Map([['A', {}], ['B', {}]]), e => events.push(e))
  race.loadChain = async () => { throw Error('RPC unavailable') }
  const message = { version: 1, roundId: 0, ready: true, trackId: track.trackId }
  for (const id of ['A','B']) {
    race.join(id)
    race.handle(id, { ...message, eventId: 'ready', type: 'race:ready' })
  }
  await race.handle('A', { ...message, eventId: 'lock', type: 'race:lock', txHash: '0x'+'11'.repeat(32) })
  assert.equal(events.at(-1).type, 'race:verificationFailed')
  assert.equal(race.phase, 'lobby')
  assert.ok(events.every(e => e.type !== 'race:layout' && e.mode !== 'local'))
})

test('explicit testnet joins cannot silently enter a local race', async (t) => {
  const server = createServer()
  const relay = attachRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { relay.close(); server.close() })
  async function join(data) {
    const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/multiplayer')
    await once(ws, 'open')
    ws.send(JSON.stringify({ type: 'join', race: true, name: 'pilot', ...data }))
    return JSON.parse((await once(ws, 'message'))[0])
  }
  const state = { ...pose(0), speed: 0, heading: 0, wheelAngle: 0 }
  const local = await join({ create: true, mode: 'local', state })
  assert.equal(local.type, 'welcome')
  assert.equal((await join({ room: local.room, mode: 'testnet' })).type, 'error')
  assert.equal((await join({ create: true, mode: 'testNet', state })).type, 'error')
})

test('frontend examples match the wire budget, shared track and local commitment', async () => {
  const { default: messages } = await import('../server/race-examples.json', { with: { type: 'json' } })
  const seen = new Set()
  for (const m of Object.values(messages)) {
    assert.ok(Buffer.byteLength(JSON.stringify(m)) <= 2048)
    if (!m.type.startsWith('race:')) continue
    assert.equal(m.version, 1)
    assert.equal(m.roundId, messages.lobby.roundId)
    assert.ok(m.eventId && !seen.has(m.eventId))
    seen.add(m.eventId)
    if (m.trackHash) assert.equal(m.trackHash, trackHash)
  }
  const { trapType, primarySlot, fallbackSlot, salt } = messages.reveal
  assert.equal(messages.commit.digest, hash([
    messages.lobby.roundId, trackHash, messages.welcome.id,
    trapType, primarySlot, fallbackSlot, salt,
  ]))
  const { start, r, events } = fixture()
  start(null)
  assert.ok(r.pose('A', messages.state.state))
  assert.equal(events.at(-1).nextGate, messages.progress.nextGate)
})

test('cars can touch only while both are racing', () => {
  const race = new Race(new Map([['a', {}], ['b', {}]]), () => {})
  race.join('a')
  race.join('b')
  assert.equal(race.canTouch('a', 'b'), false)
  race.phase = 'racing'
  assert.equal(race.canTouch('a', 'b'), true)
  assert.equal(race.canTouch('a', 'x'), false)
  race.seats.get('b').done = true
  assert.equal(race.canTouch('a', 'b'), false)
})

test('ten racers start from their own grid places and all finish', async () => {
  const { grid } = await import('../server/route.mjs')
  const { solve, reachable } = await import('../server/chaos.mjs')
  let now = 1000, n = 0
  const ids = Array.from({ length: 10 }, (_, i) => 'P' + i), events = []
  const r = new Race(new Map(ids.map((id) => [id, {}])), (m) => events.push(m), () => now)
  const send = (id, type, data = {}) =>
    r.handle(id, { type: 'race:' + type, version: 1, roundId: 0, eventId: 'e' + n++, ...data })
  for (const id of ids) r.join(id)
  for (const id of ids) send(id, 'ready', { ready: true, trackId: track.trackId })
  send('P0', 'lock')
  const picks = ids.map((id, i) => ({
    trapType: 1 + (i % 3), primarySlot: 3 + i, fallbackSlot: 3 + ((i + 5) % 12), salt: '0x' + 'ab'.repeat(32),
  }))
  ids.forEach((id, i) => {
    const { trapType, primarySlot, fallbackSlot, salt } = picks[i]
    send(id, 'commit', { digest: hash([0, trackHash, id, trapType, primarySlot, fallbackSlot, salt]) })
  })
  now += 20001
  r.tick()
  ids.forEach((id, i) => send(id, 'reveal', picks[i]))
  assert.equal(r.phase, 'resolving')
  const { placements } = r.layout
  assert.ok(placements.length >= 5 && placements.length <= 8, 'one lane stays open')
  assert.ok(reachable(placements.reduce((m, t) => m | (1 << t.slotId), 0)))
  for (const id of ids) send(id, 'ack', { trackHash })
  now += 3001
  r.tick()
  assert.equal(r.phase, 'racing')
  ids.forEach((id, i) => assert.equal(r.pose(id, world(grid(i))), true, id))
  // The last row cannot claim the front one.
  assert.equal(r.pose('P9', world(point(30))), false)
  for (let d = -15; d <= 255; d += 3) {
    now += 100
    for (const id of ids) if (!r.seats.get(id).done) r.pose(id, world(point(d)))
  }
  assert.equal(r.phase, 'finished')
  assert.equal(events.at(-1).standings.filter((s) => !s.dnf).length, 10)
  const started = performance.now()
  const same = new Map(ids.map((id) => [id, { trapType: 1, primarySlot: 3, fallbackSlot: 14 }]))
  assert.equal(solve(7, ids, same).placements.length, 2)
  solve(3, ids, new Map(ids.map((id, i) => [id, picks[i]])))
  assert.ok(performance.now() - started < 500)
})

test('the race moves on as soon as every choice is sealed, or without the silent', () => {
  for (const silent of [false, true]) {
    let now = 1000, n = 0
    const r = new Race(new Map([['A', {}], ['B', {}]]), () => {}, () => now)
    const send = (id, type, data = {}) =>
      r.handle(id, { type: 'race:' + type, version: 1, roundId: 0, eventId: 'q' + n++, ...data })
    for (const id of ['A', 'B']) r.join(id)
    for (const id of ['A', 'B']) send(id, 'ready', { ready: true, trackId: track.trackId })
    send('A', 'lock')
    send('A', 'commit', { digest: '0x' + 'a1'.repeat(32) })
    r.tick()
    assert.equal(r.phase, 'commit', 'one seal is still missing')
    if (silent) now += 8000
    else send('B', 'commit', { digest: '0x' + 'b2'.repeat(32) })
    r.tick()
    assert.equal(r.phase, 'reveal')
  }
})
