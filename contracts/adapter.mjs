import {
  createPublicClient,
  http,
  encodeAbiParameters,
  keccak256,
  toHex,
  getAddress,
  parseEventLogs,
  parseAbi,
  verifyMessage,
} from 'viem'
import { monadTestnet, foundry } from 'viem/chains'
import v1Abi from './RaceRoom.abi.json' with { type: 'json' }
import { fields, cost } from '../server/strategy.mjs'

export const v2Abi = parseAbi([
  'struct StrategyV1 { ' +
    fields.map((k) => 'uint8 ' + k + ';').join(' ') +
    ' }',
  'struct Choice { uint8 trapType; uint8 primarySlot; uint8 fallbackSlot; }',
  'struct Result { uint8 slot; uint8 energy; }',
  'struct Round { bytes32 trackHash; uint8 rulesVersion; uint256 commitDeadline; uint256 revealDeadline; uint8 status; address[] participants; bytes32[] commitments; Choice[] revealedChoices; Result[] resolvedLayout; StrategyV1[] strategies; uint16[] spent; }',
  'function RULES_VERSION() view returns (uint8)',
  'function nextId() view returns (uint256)',
  'function quote(StrategyV1 s) pure returns (uint16)',
  'function createRound(address[] players) returns (uint256 id)',
  'function commit(uint256 id, bytes32 digest)',
  'function reveal(uint256 id, StrategyV1 s, bytes32 salt)',
  'function resolve(uint256 id)',
  'function getRound(uint256 id) view returns (Round)',
  'function getLayout(uint256 id) view returns (Result[])',
  'function getPlayerEnergy(uint256 id, address player) view returns (uint8)',
  'function getBudget(uint256 id, address player) view returns (uint16 initial, uint16 spent, uint16 remaining, StrategyV1 strategy)',
  'event Created(uint256 indexed roundId)',
  'event Resolved(uint256 indexed roundId, uint8 status, Result[] layout)',
  'error InvalidStrategy()',
  'error OverBudget()',
])

export function commitmentV2(
  chainId,
  address,
  id,
  trackHash,
  player,
  strategy,
  salt = toHex(crypto.getRandomValues(new Uint8Array(32))),
) {
  cost(strategy)
  const types = [
    'uint256',
    'address',
    'uint8',
    'uint256',
    'bytes32',
    'address',
    ...fields.map(() => 'uint8'),
    'bytes32',
  ]
  // A static tuple encodes inline, exactly as in RaceRoomV2.reveal.
  const digest = keccak256(
    encodeAbiParameters(
      types.map((type) => ({ type })),
      [
        BigInt(chainId),
        address,
        2,
        BigInt(id),
        trackHash,
        player,
        ...fields.map((k) => strategy[k]),
        salt,
      ],
    ),
  )
  return { digest, salt }
}

export function commitment(
  chainId,
  address,
  id,
  trackHash,
  player,
  c,
  salt = toHex(crypto.getRandomValues(new Uint8Array(32))),
) {
  const types = [
    'uint256',
    'address',
    'uint256',
    'bytes32',
    'address',
    'uint8',
    'uint8',
    'uint8',
    'bytes32',
  ]
  const digest = keccak256(
    encodeAbiParameters(
      types.map((type) => ({ type })),
      [
        BigInt(chainId),
        address,
        BigInt(id),
        trackHash,
        player,
        c.trapType,
        c.primarySlot,
        c.fallbackSlot,
        salt,
      ],
    ),
  )
  return { digest, salt }
}
export function adapter(
  address,
  rpc = 'https://testnet-rpc.monad.xyz',
  local = false,
  rulesVersion = 1,
) {
  if (![1, 2].includes(rulesVersion)) throw Error('Invalid rules version')
  const abi = rulesVersion === 2 ? v2Abi : v1Abi
  address = getAddress(address)
  const chain = local ? foundry : monadTestnet
  const client = createPublicClient({
    chain,
    transport: http(rpc),
    pollingInterval: 250,
  })
  const config = { address, abi }
  async function check() {
    if (
      (await client.getChainId()) !== chain.id ||
      !(await client.getCode({ address }))
    )
      throw Error('Wrong network or missing code')
    if (
      rulesVersion === 2 &&
      (await client.readContract({
        ...config,
        functionName: 'RULES_VERSION',
      })) !== 2
    )
      throw Error('RaceRoomV2 required')
  }
  async function receipt(hash, eventName) {
    await check()
    const receipt = await client.waitForTransactionReceipt({
      hash,
      confirmations: 2,
      timeout: 15000,
    })
    if (
      !local &&
      (await client.getBlock({ blockTag: 'finalized' })).number <
        receipt.blockNumber
    )
      throw Error('Not finalized yet')
    if (
      receipt.status !== 'success' ||
      receipt.to?.toLowerCase() !== address.toLowerCase() ||
      receipt.transactionHash !== hash
    )
      throw Object.assign(Error('Invalid transaction'), {
        code: 'INVALID_PROOF',
      })
    const logs = parseEventLogs({
      abi,
      eventName,
      logs: receipt.logs.filter(
        (l) => l.address.toLowerCase() === address.toLowerCase(),
      ),
    })
    if (logs.length !== 1)
      throw Object.assign(Error('Unexpected event'), { code: 'INVALID_PROOF' })
    return logs[0].args
  }
  async function submit(wallet, functionName, args) {
    await check()
    if ((await wallet.getChainId()) !== chain.id)
      throw Error('Wrong wallet network')
    const { request } = await client.simulateContract({
      ...config,
      functionName,
      args,
      account: wallet.account,
    })
    return wallet.writeContract({ ...request, chain })
  }
  async function write(wallet, functionName, args) {
    const start = performance.now()
    const hash = await submit(wallet, functionName, args)
    const r = await client.waitForTransactionReceipt({
      hash,
      confirmations: 2,
      timeout: 30000,
    })
    if (r.status !== 'success' || r.transactionHash !== hash)
      throw Error('Transaction failed or replaced')
    return {
      hash,
      gasUsed: r.gasUsed,
      elapsedMs: Math.round(performance.now() - start),
    }
  }
  const read = (id) =>
    client.readContract({
      ...config,
      functionName: 'getRound',
      args: [BigInt(id)],
    })
  return {
    address,
    chainId: chain.id,
    rulesVersion,
    check,
    receipt,
    submit,
    write,
    read,
    async authenticate(message, wallet, signature) {
      const account = getAddress(wallet)
      if (!(await verifyMessage({ address: account, message, signature })))
        throw Error('Invalid seat signature')
      return account
    },
  }
}
