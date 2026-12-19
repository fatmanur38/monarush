import { existsSync, writeFileSync } from 'node:fs'
import { getAddress } from 'viem'
import { adapter } from './adapter.mjs'
import { trackHash } from '../server/chaos.mjs'
import {
  guarded,
  idleNonce,
  requireSafe,
  setup,
  build,
  manifest,
  save,
  finalized,
  budget,
  explorer,
  json,
} from './testnet.mjs'

await guarded(async () => {
  const sourceCommit = build()
  const { client, artifact, record, address, wallet, rpc, deployHash } =
    await setup()
  const journal = new URL('./.env.deployment-journal-v2', import.meta.url)
  const pending = existsSync(journal) ? json(journal) : null
  let hash = deployHash || pending?.hash
  if (address && !hash) {
    console.log(
      'Matching contract exists. Set MONAD_V2_DEPLOY_TX to recover proof.',
    )
    return
  }
  if (!hash) {
    requireSafe(!pending, 'Inspect previous deployment attempt before retrying')
    const sender = wallet('A')
    const other = wallet('B')
    requireSafe(
      sender.account.address !== other.account.address,
      'Use distinct wallets',
    )
    const nonce = await idleNonce(client, sender.account.address)
    await idleNonce(client, other.account.address)
    await budget(client, other.account.address, 450000n)
    const request = { account: sender.account, data: artifact.bytecode.object }
    const gas = await client.estimateGas(request)
    await budget(client, sender.account.address, gas + 1800000n)
    requireSafe(
      process.argv[2] === '--broadcast-monad-testnet',
      'Preflight only. No transaction sent.',
    )
    const sentAt = new Date().toISOString()
    writeFileSync(journal, JSON.stringify({ sourceCommit, sentAt }), {
      flag: 'wx',
      mode: 0o600,
    })
    hash = await sender.deployContract({
      abi: artifact.abi,
      bytecode: request.data,
      nonce,
      gas: (gas * 12n) / 10n,
    })
    save(journal, { hash, sourceCommit, sentAt })
    console.log('Deployment', explorer + '/tx/' + hash)
  }
  requireSafe(/^0x[a-fA-F0-9]{64}$/.test(hash), 'Invalid deployment hash')
  const receipt = await client.waitForTransactionReceipt({
    hash,
    confirmations: 2,
    timeout: 30000,
  })
  requireSafe(
    receipt.transactionHash === hash &&
      receipt.status === 'success' &&
      receipt.to === null &&
      receipt.contractAddress,
    'Invalid deployment receipt',
  )
  const block = await finalized(client, receipt)
  const contractAddress = getAddress(receipt.contractAddress)
  if (address)
    requireSafe(contractAddress === getAddress(address), 'Different contract')
  const code = await client.getCode({
    address: contractAddress,
    blockNumber: block.number,
  })
  requireSafe(
    code === artifact.deployedBytecode.object,
    'Deployment bytecode mismatch',
  )
  await adapter(contractAddress, rpc, false, 2).check()
  await client.readContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName: 'nextId',
  })
  save(manifest, {
    ...json(manifest),
    v2: {
      chainId: 10143,
      network: 'Monad Testnet',
      contractName: 'RaceRoomV2',
      contractAddress,
      deploymentTransactionHash: hash,
      deploymentBlock: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      compilerVersion: artifact.metadata.compiler.version,
      rulesVersion: 2,
      trackHash,
      explorerUrl: explorer + '/address/' + contractAddress,
      deployedAt: new Date(Number(block.timestamp) * 1000).toISOString(),
      sourceCommit:
        pending?.hash === hash
          ? pending.sourceCommit
          : record.sourceCommit || sourceCommit,
    },
  })
  console.log('Verified runtime', explorer + '/address/' + contractAddress)
})
