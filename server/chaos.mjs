import track from './track.json' with { type: 'json' }
import { createHash } from 'node:crypto'

export const hash = (value) =>
  '0x' + createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const trackHash = hash(track)
export const costs = [0, 10, 15, 20]
export function valid({ trapType, primarySlot: a, fallbackSlot: b }) {
  return (
    [1, 2, 3].includes(trapType) &&
    a !== b &&
    [a, b].every((s) => Number.isInteger(s) && s >= 3 && s < 15)
  )
}
export function reachable(blocked) {
  let mask = track.startMask
  for (let i = 1; i < track.gates.length; i++) {
    let next = 0
    track.nextMasks.forEach((edges, j) => {
      if (mask & (1 << j)) next |= edges
    })
    mask = next & ~(blocked >>> (3 * i))
  }
  return mask !== 0
}

// Missing reveals retain their seats for the rotating tie break.
export function solve(roundId, seats, choices) {
  const n = seats.length
  if (
    n < 2 ||
    n > 4 ||
    new Set(seats).size !== n ||
    !Number.isSafeInteger(roundId) ||
    roundId < 0 ||
    !reachable(0) ||
    [...choices].some(([id, c]) => !seats.includes(id) || !valid(c))
  )
    throw Error('Invalid round')
  let best = -1,
    winner
  function visit(i, blocked, count, primary, tie, picks) {
    if (i === n) {
      const score = (count * 5 + primary) * 81 + tie
      if (score > best && reachable(blocked)) {
        best = score
        winner = picks.slice()
      }
      return
    }
    const seat = ((roundId % n) + i) % n,
      c = choices.get(seats[seat])
    for (let rank = c ? 2 : 0; rank >= 0; rank--) {
      const slot =
        rank === 2 ? c.primarySlot : rank === 1 ? c.fallbackSlot : null
      const bit = rank ? 1 << slot : 0
      if (blocked & bit) continue
      picks[seat] = slot
      visit(
        i + 1,
        blocked | bit,
        count + Number(rank > 0),
        primary + Number(rank === 2),
        tie * 3 + rank,
        picks,
      )
    }
  }
  visit(0, 0, 0, 0, 0, [])
  const placements = [],
    balances = {}
  seats.forEach((playerId, i) => {
    const slotId = winner[i],
      c = choices.get(playerId)
    balances[playerId] = 100
    if (slotId === null) return
    balances[playerId] -= costs[c.trapType]
    placements.push({
      playerId,
      trapType: c.trapType,
      slotId,
      primary: slotId === c.primarySlot,
    })
  })
  return { trackHash, placements, balances }
}
