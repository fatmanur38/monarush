import { setTimeout as sleep } from 'node:timers/promises'
import { getAddress } from 'viem'
import assert from 'node:assert/strict'
import { budget, cost, strategyOf } from '../server/strategy.mjs'
import { adapter, commitment, commitmentV2, v2Abi } from './adapter.mjs'
import { verifyResolved } from './browser.mjs'
import { verifyRound } from '../server/chain.mjs'
import { solve, trackHash, reachable } from '../server/chaos.mjs'
import { explorer, finalized, requireSafe } from './testnet.mjs'

export async function runRound({
  client,
  wallets,
  rpc,
  address,
  local = false,
  serial = false,
  rulesVersion = local ? 1 : 2,
  record = () => {},
}) {
  const chainId = await client.getChainId()
  requireSafe(chainId === (local ? 31337 : 10143), 'Unexpected chain')
  const api = adapter(address, rpc, local, rulesVersion)
  const reader = adapter(address, local ? rpc : undefined, local, rulesVersion)
  await Promise.all([api.check(), reader.check()])
  const players = wallets.map((w, i) => ({
    id: String(i),
    wallet: getAddress(w.account.address),
  }))
  const seats = players.map((p) => p.wallet)
  assert.equal(new Set(seats).size, 2)
  const report = {
    rulesVersion,
    chainId,
    address,
    serial,
    transactions: [],
    verified: false,
  }
  const start = Date.now()
  async function tx(i, name, args) {
    const row = { action: name, seat: i, status: 'pending' }
    report.transactions.push(row)
    try {
      const sent = Date.now()
      row.submitStartedAt = new Date(sent).toISOString()
      const hash = await api.submit(wallets[i], name, args)
      row.hash = hash
      if (!local) row.explorer = explorer + '/tx/' + hash
      row.hashReceivedAt = new Date().toISOString()
      record(report)
      const receipt = await client.waitForTransactionReceipt({
        hash,
        timeout: 20000,
      })
      row.receiptStatus = receipt.status
      row.receiptMs = Date.now() - sent
      row.gasUsed = String(receipt.gasUsed)
      row.blockNumber = String(receipt.blockNumber)
      requireSafe(
        receipt.transactionHash === hash &&
          receipt.status === 'success' &&
          getAddress(receipt.to) === getAddress(address) &&
          getAddress(receipt.from) === seats[i],
        'Transaction mismatch',
      )
      const confirmed = await client.waitForTransactionReceipt({
        hash,
        confirmations: 2,
        timeout: 15000,
      })
      assert.equal(confirmed.blockHash, receipt.blockHash)
      row.confirmedMs = Date.now() - sent
      const block = local
        ? await client.getBlock({ blockNumber: receipt.blockNumber })
        : await finalized(client, receipt)
      row.finalizedMs = local ? null : Date.now() - sent
      row.blockTime = Number(block.timestamp)
      row.status = 'success'
      return hash
    } catch (e) {
      row.status = 'unverified'
      throw e
    } finally {
      record(report)
    }
  }
  const created = await tx(0, 'createRound', [seats])
  const round = await verifyRound(api, created, players)
  assert.equal(round.status, 1)
  const id = BigInt(round.id)
  report.chainRoundId = round.id
  report.commitDeadline = Number(round.commitDeadline)
  report.revealDeadline = Number(round.revealDeadline)
  assert.equal((await reader.receipt(created, 'Created')).roundId, id)
  const traps = [
    { trapType: 1, primarySlot: 4, fallbackSlot: 10 },
    { trapType: 3, primarySlot: 4, fallbackSlot: 14 },
  ]
  const v2 = rulesVersion === 2
  const choices = v2
    ? [
        { ...strategyOf(traps[0]), engine: 1, turbo: 1, bombs: 1, nitros: 2 },
        { ...strategyOf(traps[1]), armor: 1, tires: 1, shields: 2 },
      ]
    : traps
  const readBudget = (player) =>
    client.readContract({
      address,
      abi: v2Abi,
      functionName: 'getBudget',
      args: [id, player],
    })
  if (v2)
    for (const player of seats)
      assert.deepEqual((await readBudget(player)).slice(0, 3), [
        budget,
        0,
        budget,
      ])
  const locks = choices.map((c, i) =>
    (v2 ? commitmentV2 : commitment)(
      chainId,
      address,
      id,
      trackHash,
      seats[i],
      c,
    ),
  )
  async function pair(name, args, deadline) {
    const run = async (i) => {
      const latest = await client.getBlock()
      requireSafe(latest.timestamp < deadline, 'Transaction window closed')
      return tx(i, name, args(i))
    }
    const before = Date.now()
    if (serial) {
      await run(0)
      await run(1)
    } else {
      const results = await Promise.allSettled([run(0), run(1)])
      for (const result of results)
        if (result.status === 'rejected') throw result.reason
    }
    report[name + 'Ms'] = Date.now() - before
    report[name + 'RemainingSeconds'] =
      Number(deadline) -
      Math.max(
        ...report.transactions
          .filter((t) => t.action === name)
          .map((t) => t.blockTime),
      )
  }
  await pair('commit', (i) => [id, locks[i].digest], round.commitDeadline)
  assert.deepEqual(
    (await api.read(id)).commitments,
    locks.map((c) => c.digest),
  )
  async function waitUntil(deadline) {
    if (local) {
      await client.request({
        method: 'evm_setNextBlockTimestamp',
        params: [Number(deadline)],
      })
      await client.request({ method: 'evm_mine' })
    }
    const timeout = Date.now() + 35000
    while ((await client.getBlock()).timestamp < deadline) {
      requireSafe(Date.now() < timeout, 'Block time stalled')
      await sleep(350)
    }
  }
  await waitUntil(round.commitDeadline)
  await pair(
    'reveal',
    (i) => [id, choices[i], locks[i].salt],
    round.revealDeadline,
  )
  const revealed = await api.read(id)
  assert.deepEqual(revealed.revealedChoices, traps)
  if (v2) assert.deepEqual(revealed.strategies, choices)
  // Mirror the server's resolving phase, even when early resolution is possible.
  await waitUntil(round.revealDeadline)
  const resolved = await tx(0, 'resolve', [id])
  const final = await verifyRound(api, resolved, players, round.id)
  const event = await reader.receipt(resolved, 'Resolved')
  const ids = players.map((p) => p.id)
  const ref = solve(
    round.id,
    ids,
    new Map(ids.map((key, i) => [key, choices[i]])),
  )
  const expected = ids.map((key) => ({
    slot: ref.placements.find((p) => p.playerId === key)?.slotId ?? 0,
    energy: ref.balances[key],
  }))
  assert.deepEqual(final.resolvedLayout, expected)
  assert.equal(ref.placements.filter((t) => t.primary).length, 1)
  assert.ok(reachable(expected.reduce((mask, t) => mask | (1 << t.slot), 0)))
  const browser = await reader.read(id)
  assert.deepEqual(browser.participants, seats)
  assert.equal(browser.trackHash, trackHash)
  assert.equal(browser.rulesVersion, rulesVersion)
  if (v2) {
    ref.strategies = {}
    ref.mkrBalances = {}
    for (const [i, key] of ids.entries()) {
      const s = choices[i],
        spent = cost(s)
      assert.deepEqual(await readBudget(seats[i]), [
        budget,
        spent,
        budget - spent,
        s,
      ])
      ref.strategies[key] = s
      ref.mkrBalances[key] = budget - spent
    }
  }
  verifyResolved(
    event,
    browser,
    { rulesVersion, chainRoundId: round.id, players },
    ref,
  )
  report.layout = ref
  report.totalMs = Date.now() - start
  report.totalGas = String(
    report.transactions.reduce((n, t) => n + BigInt(t.gasUsed), 0n),
  )
  report.meanConfirmationMs = Math.round(
    report.transactions.reduce((n, t) => n + t.confirmedMs, 0) / 6,
  )
  report.verified = true
  record(report)
  return report
}
