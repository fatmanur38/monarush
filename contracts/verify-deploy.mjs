// Read-only. Compare the finalized deployment with this checkout's Foundry build.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createPublicClient, http } from 'viem'
import { monadTestnet } from 'viem/chains'

const hash = process.argv[2]
assert.match(hash ?? '', /^0x[\da-fA-F]{64}$/, 'Pass the deployment transaction hash')
const artifact = JSON.parse(readFileSync(
  new URL('./out/RaceRoom.sol/RaceRoom.json', import.meta.url),
))
const client = createPublicClient({
  chain: monadTestnet,
  transport: http(process.env.MONAD_RPC_URL || 'https://testnet-rpc.monad.xyz'),
})
assert.equal(await client.getChainId(), 10143)
const receipt = await client.getTransactionReceipt({ hash })
assert.equal(receipt.status, 'success')
assert.equal(receipt.to, null)
const address = receipt.contractAddress
assert.ok(address, 'Missing deployed address')
const finalized = await client.getBlock({ blockTag: 'finalized' })
assert.ok(finalized.number >= receipt.blockNumber, 'Wait for finality')
const code = await client.getCode({ address, blockNumber: finalized.number })
assert.ok(code && code !== '0x' && code === artifact.deployedBytecode.object,
  'Runtime bytecode differs from RaceRoom')
console.log('MONAD_CONTRACT=' + address)
console.log('gasUsed', receipt.gasUsed.toString())
console.log('https://testnet.monadscan.com/tx/' + receipt.transactionHash)
console.log('https://testnet.monadscan.com/address/' + address)
