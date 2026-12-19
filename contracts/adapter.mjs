import {
  createPublicClient,
  http,
  encodeAbiParameters,
  keccak256,
  toHex,
  getAddress,
  parseEventLogs,
  verifyMessage,
} from 'viem'
import { monadTestnet, foundry } from 'viem/chains'
import abi from './RaceRoom.abi.json' with { type: 'json' }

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
) {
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
      throw Object.assign(Error('Invalid transaction'), { code: 'INVALID_PROOF' })
    const logs = parseEventLogs({
      abi,
      eventName,
      logs: receipt.logs.filter(
        (l) => l.address.toLowerCase() === address.toLowerCase(),
      ),
    })
    if (logs.length !== 1) throw Object.assign(Error('Unexpected event'), { code: 'INVALID_PROOF' })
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
