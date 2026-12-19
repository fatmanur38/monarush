// Browser-safe. Canonical field order is also the Solidity tuple order.
export const budget = 200
export const catalog = Object.freeze({
  engine: [50, 2],
  turbo: [40, 2],
  tires: [30, 1],
  armor: [40, 1],
  bombs: [35, 2],
  nitros: [25, 3],
  shields: [30, 2],
})
const traps = [0, 25, 20, 30]
const slots = ['trapType', 'primarySlot', 'fallbackSlot']
export const fields = Object.freeze([...Object.keys(catalog), ...slots])
export function cost(s) {
  if (
    !s ||
    typeof s !== 'object' ||
    Array.isArray(s) ||
    Object.keys(s).length !== fields.length ||
    !fields.every((k) => Object.hasOwn(s, k) && Number.isInteger(s[k]))
  )
    throw Error('Invalid StrategyV1')
  const { trapType, primarySlot: a, fallbackSlot: b } = s
  if (
    trapType < 1 ||
    trapType > 3 ||
    a === b ||
    a < 3 ||
    a > 14 ||
    b < 3 ||
    b > 14
  )
    throw Error('Invalid sabotage')
  let sum = traps[trapType]
  for (const [key, [price, max]] of Object.entries(catalog)) {
    if (s[key] < 0 || s[key] > max) throw Error('Invalid quantity')
    sum += price * s[key]
  }
  if (sum > budget) throw Error('MKR budget exceeded')
  return sum
}
export function strategyOf(plan) {
  const s =
    plan.strategy === undefined
      ? Object.fromEntries(
          fields.map((k) => [k, slots.includes(k) ? plan[k] : 0]),
        )
      : plan.strategy
  cost(s)
  if (!slots.every((k) => s[k] === plan[k])) throw Error('Conflicting sabotage')
  return Object.fromEntries(fields.map((k) => [k, s[k]]))
}
export const localPayload = (round, track, id, s, salt) => [
  2,
  round,
  track,
  id,
  ...fields.map((k) => s[k]),
  salt,
]
