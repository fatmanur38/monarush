import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cost, strategyOf, catalog } from '../server/strategy.mjs'
import { Race } from '../server/race.mjs'
import { trackHash } from '../server/chaos.mjs'
import { seal, validGrid } from '../src/race/round.ts'
import { trackId, pose, point } from '../src/race/track.ts'
import { verifyRound } from '../server/chain.mjs'
import { commitmentV2 } from '../contracts/adapter.mjs'

const plan = { trapType: 1, primarySlot: 5, fallbackSlot: 10 }
const full = {
  engine: 1,
  turbo: 1,
  tires: 0,
  armor: 0,
  bombs: 1,
  nitros: 2,
  shields: 0,
  ...plan,
}
test('MKR exact budget, mandatory trap and limits', () => {
  assert.equal(cost(full), 200)
  const base = strategyOf(plan)
  assert.equal(cost(base), 25)
  for (const [k, [price, max]] of Object.entries(catalog)) {
    assert.equal(cost({ ...base, [k]: max }), 25 + max * price)
    for (const n of [-1, 0.5, max + 1, '1'])
      assert.throws(() => cost({ ...base, [k]: n }))
  }
  for (const change of [
    { tires: 1 },
    { trapType: 0 },
    { trapType: 4 },
    { primarySlot: 2 },
    { fallbackSlot: 15 },
    { primarySlot: 10 },
    { speed: 2 },
  ]) {
    assert.throws(() => cost({ ...full, ...change }))
  }
  assert.throws(() => strategyOf({ ...plan, trapType: 2, strategy: full }))
  assert.throws(() => strategyOf({ ...plan, strategy: null }))
})

function fixture() {
  let now = 1000
  const ids = ['a', 'b'],
    events = []
  const race = new Race(
    new Map(ids.map((k) => [k, {}])),
    (e) => events.push(e),
    () => now,
  )
  const send = (k, type, data = {}) =>
    race.handle(k, {
      type: 'race:' + type,
      version: 1,
      roundId: race.roundId,
      eventId: crypto.randomUUID(),
      ...data,
    })
  const step = (ms) => {
    now += ms
    race.tick()
  }
  ids.forEach((k) => race.join(k))
  function start(a = full, b = { ...strategyOf(plan), armor: 1, shields: 1 }) {
    const locks = ids.map((k, i) =>
      seal(race.roundId, k, { ...plan, strategy: i ? b : a }),
    )
    ids.forEach((k) => send(k, 'ready', { trackId, ready: true }))
    send('a', 'lock')
    ids.forEach((k, i) => send(k, 'commit', { digest: locks[i].digest }))
    step(20000)
    send('a', 'reveal', {
      ...locks[0].choice,
      strategy: { ...a, engine: 0, bombs: 0, tires: 1 },
    })
    send('a', 'reveal', { ...locks[0].choice, primarySlot: 6 })
    assert.equal(race.seats.get('a').choice, undefined)
    assert.ok(!events.some((e) => e.strategies))
    ids.forEach((k, i) => send(k, 'reveal', locks[i].choice))
    const grid = events.at(-1),
      lobby = events.at(-2)
    assert.ok(validGrid(lobby, grid))
    assert.ok(!validGrid(lobby, { ...grid, mkrBalances: { a: 999, b: 1 } }))
    ids.forEach((k) => send(k, 'ack', { trackHash }))
    step(3000)
    ids.forEach((k) => assert.ok(race.pose(k, pose(point(0)))))
    return grid
  }
  return { start, send, race, step, events }
}
test('local reveal binds purchases, layout splits energy from MKR', () => {
  const { start } = fixture()
  const g = start()
  assert.deepEqual(g.strategies.a, full)
  assert.deepEqual(g.mkrBalances, { a: 0, b: 105 })
  assert.deepEqual(g.balances, { a: 90, b: 90 })
})
test('V2 domain and all purchases affect the commitment', () => {
  const args = [
    10143,
    '0x' + '11'.repeat(20),
    0,
    trackHash,
    '0x' + '22'.repeat(20),
    strategyOf(plan),
    '0x' + '33'.repeat(32),
  ]
  const digest = commitmentV2(...args).digest
  for (const k of Object.keys(catalog)) {
    const next = args.slice()
    next[5] = { ...args[5], [k]: 1 }
    assert.notEqual(commitmentV2(...next).digest, digest)
  }
})
test('chain validation checks version, cost and independent Chaos resolution', async () => {
  const players = ['a', 'b'].map((id) => ({ id, wallet: id }))
  const layout = [
    { slot: 5, energy: 90 },
    { slot: 10, energy: 90 },
  ]
  const r = {
    status: 2,
    trackHash,
    participants: ['a', 'b'],
    rulesVersion: 2,
    strategies: [full, full],
    spent: [200, 200],
    revealedChoices: [plan, plan],
    resolvedLayout: layout,
  }
  const api = {
    rulesVersion: 2,
    receipt: async () => ({ roundId: 0n, status: 2, layout }),
    read: async () => r,
  }
  const verify = () => verifyRound(api, 'fixture', players, 0)
  await verify()
  r.spent[0] = 100
  await assert.rejects(verify)
  r.spent[0] = 200
  layout[1].slot = 5
  await assert.rejects(verify)
  layout[1].slot = 10
  r.rulesVersion = 1
  await assert.rejects(verify)
})

test('stock, replay protection, armor, cooldown, box independence and rematch', () => {
  const { race, step, start, send, events } = fixture()
  start()
  const a = race.seats.get('a'),
    b = race.seats.get('b')
  const use = (k, itemId, data = {}) => send(k, 'use', { itemId, ...data })
  assert.deepEqual(a.stock, { bombs: 1, nitros: 2, shields: 0 })
  a.item = { itemId: 'box', kind: 'shield' }
  use('a', 'loadout:bomb')
  const hit = events.find((e) => e.effect === 'bomb')
  assert.equal(hit.endsAtMs - race.now(), 1125)
  assert.equal(a.item.itemId, 'box')
  use('a', 'loadout:bomb', { stock: { bombs: 10 } })
  assert.equal(events.filter((e) => e.effect === 'bomb').length, 1)
  use('b', 'loadout:shield')
  assert.ok(b.shield)
  race.effect('a', b, 'ice', 1500)
  assert.equal(events.at(-1).effect, 'absorbed')
  use('b', 'loadout:shield')
  assert.equal(b.shield, false)
  use('a', 'nitro', { eventId: 'same' })
  assert.equal(events.at(-2).endsAtMs - race.now(), 2000)
  use('a', 'nitro')
  assert.equal(a.stock.nitros, 1)
  step(5000)
  race.pose('a', pose(point(0)))
  use('a', 'nitro', { eventId: 'same' })
  assert.equal(a.stock.nitros, 1)
  use('a', 'nitro')
  assert.equal(a.energy, 90)
  step(5000)
  race.pose('a', pose(point(0)))
  use('a', 'nitro')
  assert.equal(a.energy, 75)
  assert.deepEqual(events.at(-1).stock, { bombs: 0, nitros: 0, shields: 0 })
  race.finish('timeout')
  send('a', 'rematch')
  assert.equal(race.layout, null)
  assert.equal(race.seats.get('a').stock, undefined)
  events.length = 0
  const g = start(strategyOf(plan))
  assert.equal(g.mkrBalances.a, 175)
  assert.deepEqual(race.seats.get('a').stock, {
    bombs: 0,
    nitros: 0,
    shields: 0,
  })
})
test('movement allowance derives from verified engine level and cannot be raised by nitro', () => {
  const { race, start, step, send } = fixture()
  start()
  const sample = { ...pose(point(0)), speed: 141, engine: 2, multiplier: 99 }
  assert.equal(race.pose('b', sample), false)
  assert.equal(race.pose('a', sample), true)
  sample.speed = 150
  assert.equal(race.pose('a', sample), true)
  sample.speed = 151
  assert.equal(race.pose('a', sample), false)
  send('a', 'use', { itemId: 'nitro' })
  assert.equal(race.pose('a', sample), false)
  step(2000)
  assert.equal(race.pose('a', sample), false)
  assert.equal(
    race.pose('a', { ...sample, speed: 0, ...pose(point(100)) }),
    false,
  )
})

test('Testnet mode accepts only finalized strategy data from its V2 adapter', async () => {
  const { race, send, step, events } = fixture()
  const ids = ['a', 'b']
  const layout = [
    { slot: 5, energy: 90 },
    { slot: 10, energy: 90 },
  ]
  const txHash = '0x' + 'aa'.repeat(32)
  const result = {
    trackHash,
    participants: ids,
    status: 1,
    rulesVersion: 2,
    commitDeadline: 21n,
    revealDeadline: 31n,
  }
  race.loadChain = async () => ({
    rulesVersion: 2,
    authenticate: async (_, wallet) => wallet,
    receipt: async () => ({ roundId: 0n, status: 2, layout }),
    read: async () => result,
  })
  for (const id of ids) {
    await send(id, 'wallet', { wallet: id })
    send(id, 'ready', { ready: true, trackId })
  }
  await send('a', 'lock', { txHash })
  step(20000)
  send('a', 'reveal', { ...plan, strategy: full })
  assert.equal(race.seats.get('a').strategy, undefined)
  step(10000)
  Object.assign(result, {
    status: 2,
    resolvedLayout: layout,
    strategies: [full, strategyOf(plan)],
    revealedChoices: [plan, plan],
    spent: [199, 25],
  })
  await send('a', 'resolved', { txHash })
  assert.equal(events.at(-1).reason, 'invalid')
  assert.equal(race.layout, null)
  result.spent[0] = 200
  await send('a', 'resolved', { txHash })
  assert.equal(events.at(-1).mode, 'testnet')
  assert.deepEqual(race.layout.mkrBalances, { a: 0, b: 175 })
  assert.equal(race.seats.get('a').stock.bombs, 1)
  assert.equal(race.seats.get('b').stock.bombs, 0)
})
