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
  ['--silent', '--port', '18547', '--block-time', '1'],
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
  const lobby = { chainRoundId: Number(id), players: accounts.map(id => ({ id })) }
  verifyResolved(event, final, lobby, ref)
  assert.throws(() => verifyResolved(event, final, lobby, { ...ref, balances: {} }))
  console.table(
    [created, ...commits, ...reveals, resolved].map(
      ({ gasUsed, elapsedMs }) => ({ gasUsed, elapsedMs }),
    ),
  )
} finally {
  proc.kill()
}
