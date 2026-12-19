import test from 'node:test'
import assert from 'node:assert/strict'
import { solve, reachable } from '../server/chaos.mjs'
import layout from '../server/layout.json' with { type: 'json' }

const seats = [...'ABCD']
const choices = [
  [3, 10],
  [4, 14],
  [5, 8],
  [7, 12],
].map(([primarySlot, fallbackSlot], i) => [
  seats[i],
  { trapType: (i % 3) + 1, primarySlot, fallbackSlot },
])
function permutations(xs) {
  return xs.length
    ? xs.flatMap((x) =>
        permutations(xs.filter((y) => x !== y)).map((p) => [x, ...p]),
      )
    : [[]]
}
test('closed gate forces B fallback for all 24 submissions', () => {
  assert.equal(reachable(7 << 3), false)
  const orders = permutations(choices)
  assert.equal(orders.length, 24)
  for (const order of orders) {
    const result = solve(0, seats, new Map(order))
    assert.deepEqual(
      result.placements.map((p) => p.slotId),
      [3, 14, 5, 7],
    )
    assert.deepEqual(result.balances, { A: 90, B: 85, C: 80, D: 90 })
    assert.deepEqual({ ...layout, ...result }, layout)
  }
})
test('rotating seats break collisions and rejection is free', () => {
  for (const n of [2, 3, 4]) {
    const ids = seats.slice(0, n),
      map = new Map(ids.map((id) => [id, choices[0][1]]))
    const r = solve(1, ids, map)
    assert.equal(r.placements.length, 2)
    assert.equal(r.placements.find((p) => p.primary).playerId, 'B')
    assert.equal(
      Object.values(r.balances).filter((x) => x === 100).length,
      n - 2,
    )
    assert.deepEqual(r, solve(n + 1, ids, map))
  }
})
test('protected, malformed and repeated slots rejected', () => {
  for (const primarySlot of [0, 2, 15, 19, 10, 3.5, '3'])
    assert.throws(() =>
      solve(0, seats, new Map([['A', { ...choices[0][1], primarySlot }]])),
    )
})
