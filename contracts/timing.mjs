import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { createPublicClient, createWalletClient, http } from 'viem'
import { foundry as chain } from 'viem/chains'
import { guarded, json, requireSafe } from './testnet.mjs'
import { runRound } from './round-check.mjs'

await guarded(async () => {
  const rpc = 'http://127.0.0.1:18548'
  const proc = spawn(
    'anvil',
    ['--silent', '--host', '127.0.0.1', '--port', '18548', '--block-time', '1'],
    { stdio: 'ignore' },
  )
  try {
    await sleep(1000)
    const transport = http(rpc)
    const client = createPublicClient({
      chain,
      transport,
      pollingInterval: 150,
      cacheTime: 0,
    })
    requireSafe(
      proc.exitCode === null && (await client.getChainId()) === 31337,
      'Local Anvil required',
    )
    const wallets = (await client.request({ method: 'eth_accounts' }))
      .slice(0, 2)
      .map((account) => createWalletClient({ chain, transport, account }))
    const { abi, bytecode } = json(
      new URL('./out/RaceRoom.sol/RaceRoom.json', import.meta.url),
    )
    const hash = await wallets[0].deployContract({
      abi,
      bytecode: bytecode.object,
    })
    const { contractAddress: address } = await client.waitForTransactionReceipt(
      { hash },
    )
    for (const serial of [false, true]) {
      const { transactions, layout, ...metrics } = await runRound({
        client,
        address,
        rpc,
        wallets,
        serial,
        local: true,
      })
      console.log('Anvil only, accelerated deadlines', metrics)
      console.table(
        transactions.map(
          ({ action, seat, receiptMs, confirmedMs, gasUsed }) => ({
            action,
            seat,
            receiptMs,
            confirmedMs,
            gasUsed,
          }),
        ),
      )
      console.log(layout.placements, layout.balances)
    }
  } finally {
    proc.kill()
  }
})
