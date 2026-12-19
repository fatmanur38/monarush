import { cost, fields } from './strategy.mjs'
import { solve, trackHash } from './chaos.mjs'

// Load the separately installed adapter only for explicitly requested testnet rooms.
export function testnet() {
  const path = new URL('../contracts/adapter.mjs', import.meta.url).href
  return import(path).then(({ adapter }) =>
    adapter(process.env.MONAD_CONTRACT, process.env.MONAD_RPC_URL, false, 2),
  )
}

export async function verifyRound(api, txHash, players, expectedId) {
  const creating = expectedId === undefined
  const event = await api.receipt(txHash, creating ? 'Created' : 'Resolved')
  const { roundId } = event
  if (!creating && roundId !== BigInt(expectedId))
    throw Object.assign(Error('Different round'), { code: 'INVALID_PROOF' })
  const round = await api.read(roundId)
  // A lagging RPC replica can return an empty round after a valid receipt.
  if (!round.status) throw Error('Round not visible yet')
  if (
    round.trackHash !== trackHash ||
    round.rulesVersion !== (api.rulesVersion ?? 1) ||
    round.participants.length !== players.length ||
    !players.every((p, i) => p.wallet === round.participants[i]) ||
    roundId > BigInt(Number.MAX_SAFE_INTEGER)
  )
    throw Object.assign(Error('Wrong race'), { code: 'INVALID_PROOF' })
  if (!creating && round.rulesVersion === 2) {
    try {
      verifyEconomy(round, players, Number(roundId), event)
    } catch {
      throw Object.assign(Error('Invalid V2 resolution'), {
        code: 'INVALID_PROOF',
      })
    }
  }
  return { ...round, id: Number(roundId) }
}

function verifyEconomy(r, players, id, event) {
  const assert = (ok) => {
    if (!ok) throw Error('Inconsistent V2 round')
  }
  const ids = players.map((p) => p.id),
    choices = new Map()
  assert([2, 3].includes(r.status) && event.status === r.status)
  for (const a of [r.strategies, r.spent, r.revealedChoices])
    assert(a.length === ids.length)
  for (const [i, key] of ids.entries()) {
    const s = r.strategies[i],
      c = r.revealedChoices[i]
    assert(
      ['trapType', 'primarySlot', 'fallbackSlot'].every((k) => s[k] === c[k]),
    )
    if (!c.trapType) {
      assert(r.spent[i] === 0 && fields.every((k) => s[k] === 0))
      continue
    }
    assert(cost(s) === r.spent[i])
    choices.set(key, c)
  }
  assert(choices.size < 2 === (r.status === 3))
  const count = r.status === 3 ? 0 : ids.length
  assert(r.resolvedLayout.length === count && event.layout.length === count)
  if (!count) return
  const ref = solve(id, ids, choices)
  for (const [i, key] of ids.entries()) {
    const slot = ref.placements.find((t) => t.playerId === key)?.slotId ?? 0
    for (const result of [event.layout[i], r.resolvedLayout[i]])
      assert(result.slot === slot && result.energy === ref.balances[key])
  }
}
