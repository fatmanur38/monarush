import {
  idleNonce,
  guarded,
  requireSafe,
  setup,
  build,
  budget,
  save,
} from './testnet.mjs'
import { runRound } from './round-check.mjs'

await guarded(async () => {
  requireSafe(
    process.argv[2] === '--broadcast-monad-testnet',
    'Explicit --broadcast-monad-testnet required',
  )
  build()
  const { client, address, rpc, wallet } = await setup()
  requireSafe(address, 'Verified MONAD_V2_CONTRACT required')
  const wallets = [wallet('A'), wallet('B')]
  requireSafe(
    wallets[0].account.address !== wallets[1].account.address,
    'Use distinct wallets',
  )
  for (const [i, w] of wallets.entries()) {
    await idleNonce(client, w.account.address)
    await budget(client, w.account.address, i === 0 ? 1800000n : 450000n)
  }
  const file = new URL(
    './deployments/round-v2-' + Date.now() + '.json',
    import.meta.url,
  )
  const result = await runRound({
    client,
    address,
    rpc,
    wallets,
    record: (data) => save(file, data),
  })
  console.log('Verified two-wallet round', result.chainRoundId, file.pathname)
})
