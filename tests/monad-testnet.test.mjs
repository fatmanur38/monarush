import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { runRound } from '../contracts/round-check.mjs'
import { finalized } from '../contracts/testnet.mjs'
import { verifyResolved } from '../contracts/browser.mjs'
import { verifyRound } from '../server/chain.mjs'
import { validGrid, trackHash } from '../src/race/round.ts'
import { solve } from '../server/chaos.mjs'
import deployment from '../contracts/deployments/monad-testnet.json' with { type: 'json' }

test('no implicit broadcast and no other network accepted', async () => {
  const result = spawnSync(process.execPath, ['contracts/testnet-smoke.mjs'], {
    encoding: 'utf8',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Explicit --broadcast-monad-testnet required/)
  await assert.rejects(
    runRound({ client: { getChainId: async () => 31337 } }),
    /Unexpected chain/,
  )
})
test('finality includes the canonical receipt block', async () => {
  const receipt = { blockNumber: 5n, blockHash: 'canonical' }
  const client = {
    getBlock: async ({ blockTag }) =>
      blockTag ? { number: 7n } : { hash: 'other' },
  }
  await assert.rejects(finalized(client, receipt), /Noncanonical/)
})
test('server and browser bind the same track, seat order, event and energy across different round IDs', async () => {
  assert.equal(deployment.trackHash, trackHash)
  const players = [
    { id: 'A', wallet: 'first' },
    { id: 'B', wallet: 'second' },
  ]
  const lobby = {
    phase: 'resolving',
    players,
    mode: 'testnet',
    roundId: 3,
    chainRoundId: 0,
    trackHash,
  }
  const choices = [
    { trapType: 1, primarySlot: 4, fallbackSlot: 10 },
    { trapType: 3, primarySlot: 4, fallbackSlot: 14 },
  ]
  const grid = {
    ...solve(
      0,
      ['A', 'B'],
      new Map([
        ['A', choices[0]],
        ['B', choices[1]],
      ]),
    ),
    roundId: 3,
    chainRoundId: 0,
    mode: 'testnet',
    txHash: 'fixture',
  }
  const layout = [
    { slot: 4, energy: 90 },
    { slot: 14, energy: 80 },
  ]
  const event = { roundId: 0n, status: 2, layout }
  const result = {
    participants: players.map((p) => p.wallet),
    status: 2,
    trackHash,
    rulesVersion: 1,
    resolvedLayout: layout,
    revealedChoices: choices,
  }
  const api = { read: async () => result, receipt: async () => event }
  const r = await verifyRound(api, grid.txHash, players, 0)
  assert.equal(r.id, 0)
  assert.ok(validGrid(lobby, grid))
  verifyResolved(event, r, lobby, grid)
  await assert.rejects(verifyRound(api, grid.txHash, players, 3))
  await assert.rejects(verifyRound(api, grid.txHash, [...players].reverse(), 0))
  assert.equal(validGrid(lobby, { ...grid, chainRoundId: 3 }), false)
  assert.throws(() => verifyResolved({ ...event, roundId: 3n }, r, lobby, grid))
  assert.throws(() =>
    verifyResolved(event, r, lobby, { ...grid, balances: { A: 100, B: 80 } }),
  )
})
