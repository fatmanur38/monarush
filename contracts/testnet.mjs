import { readFileSync, existsSync, writeFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { parseEnv } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  createPublicClient,
  createWalletClient,
  http,
  getAddress,
  formatEther,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { monadTestnet as chain } from 'viem/chains'
import { trackHash } from '../server/chaos.mjs'
import track from '../server/track.json' with { type: 'json' }
import { v2Abi } from './adapter.mjs'
import assert from 'node:assert/strict'

export const explorer = 'https://testnet.monadscan.com'
export const manifest = new URL(
  './deployments/monad-testnet.json',
  import.meta.url,
)
export const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
export const save = (file, data) =>
  writeFileSync(
    file,
    JSON.stringify(data, (_, v) => (typeof v === 'bigint' ? String(v) : v), 2) +
      '\n',
  )
export function requireSafe(condition, message) {
  if (!condition) throw Object.assign(Error(message), { safe: true })
}
export async function guarded(run) {
  try {
    await run()
  } catch (e) {
    // RPC exceptions can include the URL, full calldata and signed transactions.
    console.error(
      e?.safe
        ? e.message
        : 'Check failed. Inspect the last public hash and RPC status before retrying.',
    )
    process.exitCode = 1
  }
}
export async function finalized(client, receipt) {
  for (let i = 0; i < 40; i++) {
    const head = await client.getBlock({ blockTag: 'finalized' })
    if (head.number != null && head.number >= receipt.blockNumber) {
      const block = await client.getBlock({ blockNumber: receipt.blockNumber })
      requireSafe(block.hash === receipt.blockHash, 'Noncanonical receipt')
      return block
    }
    await sleep(300)
  }
  requireSafe(false, 'Finality timed out. Verify the existing hash again.')
}
// Ignore compiler-only type names and ABI defaults omitted by parseAbi.
export function assertV2Abi(actual) {
  const normalize = (items) =>
    JSON.parse(
      JSON.stringify(
        [...items].sort((a, b) => a.name.localeCompare(b.name)),
        (k, v) =>
          k === 'internalType' ||
          (k === 'name' && v === '') ||
          (['indexed', 'anonymous'].includes(k) && v === false)
            ? undefined
            : v,
      ),
    )
  assert.deepEqual(normalize(actual), normalize(v2Abi))
}
export async function idleNonce(client, address) {
  const count = (blockTag) => client.getTransactionCount({ address, blockTag })
  const latest = await count('latest')
  const nonce = await count('pending')
  requireSafe(
    nonce === latest,
    'Pending transaction. Check the account before retrying.',
  )
  console.log('Testnet account', address, 'nonce', nonce)
  return nonce
}

export function deploymentEnv() {
  const file = new URL('./.env.testnet', import.meta.url)
  const env = { ...process.env }
  if (existsSync(file)) {
    requireSafe(
      (statSync(file).mode & 0o077) === 0,
      'Run chmod 600 contracts/.env.testnet',
    )
    const values = parseEnv(readFileSync(file, 'utf8'))
    // A one-command nonce reservation takes precedence over the template.
    if (process.env.VEHICLE_RESERVED_NONCE) delete values.VEHICLE_RESERVED_NONCE
    Object.assign(env, values)
  }
  const rpc = env.MONAD_RPC_URL || 'https://testnet-rpc.monad.xyz'
  requireSafe(new URL(rpc).protocol === 'https:', 'HTTPS RPC required')
  return { ...env, MONAD_RPC_URL: rpc }
}

export async function setup() {
  const env = deploymentEnv()
  const rpc = env.MONAD_RPC_URL
  const reads = http(rpc, { retryCount: 3, retryDelay: 200, timeout: 6000 })
  const transport = (options) => {
    const single = http(rpc, { retryCount: 0, timeout: 6000 })(options)
    const reader = reads(options)
    return {
      ...single,
      request: (request, config) =>
        /^eth_(get|chainId|estimateGas|gasPrice|feeHistory|maxPriorityFeePerGas|blockNumber|call)/.test(request.method)
          ? reader.request(request, config)
          : single.request(request, config),
    }
  }
  const client = createPublicClient({
    chain,
    // Retry transient read failures without replaying wallet submissions.
    transport: reads,
    pollingInterval: 300,
    cacheTime: 0,
  })
  requireSafe(
    chain.id === 10143 && (await client.getChainId()) === 10143,
    'Monad Testnet 10143 required',
  )
  const head = await client.getBlock({ blockTag: 'finalized' })
  requireSafe(head.number != null, 'Finalized block unavailable')
  const artifact = json(
    new URL('./out/RaceRoomV2.sol/RaceRoomV2.json', import.meta.url),
  )
  assertV2Abi(artifact.abi)
  requireSafe(
    track.rulesVersion === 1 &&
      artifact.deployedBytecode.object.includes(trackHash.slice(2)),
    'Check track and rules against RaceRoom build',
  )
  const record = json(manifest).v2
  requireSafe(
    record?.rulesVersion === 2 &&
      record.contractName === 'RaceRoomV2' &&
      record.chainId === 10143 &&
      record.trackHash === trackHash,
    'Invalid V2 manifest',
  )
  const address = env.MONAD_V2_CONTRACT || record.contractAddress
  if (address && record.contractAddress)
    assert.equal(getAddress(address), getAddress(record.contractAddress))
  if (address) {
    const code = await client.getCode({
      address: getAddress(address),
      blockNumber: head.number,
    })
    requireSafe(
      code === artifact.deployedBytecode.object,
      'Finalized code differs from RaceRoom',
    )
  }
  const wallet = (letter) => {
    const key = env['MONAD_TEST_KEY_' + letter]
    requireSafe(
      /^0x[a-fA-F0-9]{64}$/.test(key),
      'Test-only wallet ' + letter + ' not configured',
    )
    return createWalletClient({
      chain,
      transport,
      account: privateKeyToAccount(key),
    })
  }
  return {
    client,
    rpc,
    artifact,
    record,
    address,
    wallet,
    deployHash: env.MONAD_V2_DEPLOY_TX || record.deploymentTransactionHash,
  }
}
export function build() {
  const cwd = new URL('./', import.meta.url)
  const exec = (cmd, args) =>
    execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  exec('forge', ['build'])
  requireSafe(
    !exec('git', [
      'status',
      '--porcelain',
      '--',
      'src',
      'foundry.toml',
      'RaceRoom.abi.json',
    ]),
    'Commit contract build inputs first',
  )
  return exec('git', ['rev-parse', 'HEAD'])
}
export async function budget(client, address, gas) {
  const balance = await client.getBalance({ address })
  const price = await client.getGasPrice()
  console.log(
    'Test MON balance',
    formatEther(balance),
    'estimated gas',
    String(gas),
    'at current price',
    formatEther(price * gas),
  )
  requireSafe(
    balance >= price * gas * 2n,
    'Insufficient test MON including fee reserve',
  )
}
