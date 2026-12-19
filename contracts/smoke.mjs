import { runRound } from './round-check.mjs'
import { catalog, cost, strategyOf } from '../server/strategy.mjs'
import { assertV2Abi } from './testnet.mjs'
import { verifyResolved } from './browser.mjs'
// Disposable local Anvil accounts only. Run with node smoke.mjs after forge build.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, http } from 'viem'
import { foundry as chain } from 'viem/chains'
import { adapter, commitment } from './adapter.mjs'
import { trackHash, solve } from '../server/chaos.mjs'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

const proc = spawn(
  'anvil',
  ['--silent', '--host', '127.0.0.1', '--port', '18547', '--block-time', '1'],
  { stdio: 'ignore' },
)
try {
  const transport = http('http://127.0.0.1:18547')
  const client = createPublicClient({ chain, transport, pollingInterval: 150 })
  await sleep(900)
  assert.equal(proc.exitCode, null)
  assert.equal(await client.getChainId(), 31337)
  const accounts = (await client.request({ method: 'eth_accounts' })).slice(
    0,
    4,
  )
  const wallets = accounts.map((account) =>
    createWalletClient({ chain, transport, account }),
  )
  const { abi, bytecode } = JSON.parse(
    readFileSync('out/RaceRoom.sol/RaceRoom.json'),
  )
  const hash = await wallets[0].deployContract({
    abi,
    bytecode: bytecode.object,
  })
  const { contractAddress } = await client.waitForTransactionReceipt({ hash })
  const api = adapter(contractAddress, 'http://127.0.0.1:18547', true)
  const created = await api.write(wallets[0], 'createRound', [accounts])
  const { roundId: id } = await api.receipt(created.hash, 'Created')
  const choices = [
    [3, 10],
    [4, 14],
    [5, 8],
    [7, 12],
  ].map(([primarySlot, fallbackSlot], i) => ({
    trapType: (i % 3) + 1,
    primarySlot,
    fallbackSlot,
  }))
  const locks = choices.map((c, i) =>
    commitment(chain.id, contractAddress, id, trackHash, accounts[i], c),
  )
  const commits = await Promise.all(
    wallets.map((w, i) => api.write(w, 'commit', [id, locks[i].digest])),
  )
  const round = await api.read(id)
  assert.equal(round.trackHash, trackHash)
  await client.request({
    method: 'evm_setNextBlockTimestamp',
    params: [Number(round.commitDeadline)],
  })
  await client.request({ method: 'evm_mine' })
  const reveals = await Promise.all(
    wallets.map((w, i) =>
      api.write(w, 'reveal', [id, choices[i], locks[i].salt]),
    ),
  )
  const resolved = await api.write(wallets[0], 'resolve', [id])
  const event = await api.receipt(resolved.hash, 'Resolved')
  assert.equal(event.roundId, id)
  const final = await api.read(id)
  const ref = solve(
    Number(id),
    accounts,
    new Map(accounts.map((a, i) => [a, choices[i]])),
  )
  assert.deepEqual(
    final.resolvedLayout,
    accounts.map((a, i) => ({
      slot: ref.placements[i].slotId,
      energy: ref.balances[a],
    })),
  )
  const lobby = {
    chainRoundId: Number(id),
    players: accounts.map((id) => ({ id })),
  }
  verifyResolved(event, final, lobby, ref)
  assert.throws(() =>
    verifyResolved(event, final, lobby, { ...ref, balances: {} }),
  )
  console.table(
    [created, ...commits, ...reveals, resolved].map(
      ({ gasUsed, elapsedMs }) => ({ gasUsed, elapsedMs }),
    ),
  )

  const v2 = JSON.parse(readFileSync('out/RaceRoomV2.sol/RaceRoomV2.json'))
  assertV2Abi(v2.abi)
  const deployment = await wallets[0].deployContract({
    abi: v2.abi,
    bytecode: v2.bytecode.object,
  })
  const { contractAddress: address } = await client.waitForTransactionReceipt({
    hash: deployment,
  })
  const base = strategyOf(choices[0])
  const samples = [1, 2, 3].map((trapType) => ({ ...base, trapType }))
  for (const [key, [, max]] of Object.entries(catalog))
    for (let n = 1; n <= max; n++) samples.push({ ...base, [key]: n })
  for (const s of samples) {
    const price = await client.readContract({
      address,
      abi: v2.abi,
      functionName: 'quote',
      args: [s],
    })
    assert.equal(price, cost(s))
  }
  await assert.rejects(
    adapter(contractAddress, 'http://127.0.0.1:18547', true, 2).check(),
  )
  const report = await runRound({
    client,
    wallets: wallets.slice(0, 2),
    address,
    local: true,
    rulesVersion: 2,
    rpc: 'http://127.0.0.1:18547',
  })
  assert.equal(report.verified, true)
  assert.equal(report.transactions.length, 6)
  console.log(
    'Anvil V2',
    report.transactions.length,
    'transactions, gas',
    report.totalGas,
    'prices',
    samples.length,
    'balances',
    report.layout.mkrBalances,
  )
} finally {
  proc.kill()
}
