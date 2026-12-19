import { trackHash } from './chaos.mjs'

// Load the separately installed adapter only for explicitly requested testnet rooms.
export function testnet() {
  const path = new URL('../contracts/adapter.mjs', import.meta.url).href
  return import(path).then(({ adapter }) =>
    adapter(process.env.MONAD_CONTRACT, process.env.MONAD_RPC_URL),
  )
}

export async function verifyRound(api, txHash, players, expectedId) {
  const creating = expectedId === undefined
  const { roundId } = await api.receipt(
    txHash,
    creating ? 'Created' : 'Resolved',
  )
  if (!creating && roundId !== BigInt(expectedId))
    throw Error('Different round')
  const round = await api.read(roundId)
  // A lagging RPC replica can return an empty round after a valid receipt.
  if (!round.status) throw Error('Round not visible yet')
  if (
    round.trackHash !== trackHash ||
    round.rulesVersion !== 1 ||
    round.participants.length !== players.length ||
    !players.every((p, i) => p.wallet === round.participants[i]) ||
    roundId > BigInt(Number.MAX_SAFE_INTEGER)
  )
    throw Object.assign(Error('Wrong race'), { code: 'INVALID_PROOF' })
  return { ...round, id: Number(roundId) }
}
