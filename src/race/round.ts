// @ts-expect-error Shared JS module has no declaration file. Keep its boundary typed here.
import * as economy from '../../server/strategy.mjs';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import { traps } from './adapter.ts';
import type { Grid, Lobby, StrategyPlan, StrategyV1 } from './protocol.ts';
import data from '../../server/track.json' with { type: 'json' };

export const strategyOf: (plan: StrategyPlan) => StrategyV1 =
  economy.strategyOf;
const cost: (s: StrategyV1) => number = economy.cost;
const budget: number = economy.budget;
const localPayload: (
  round: number,
  track: string,
  id: string,
  s: StrategyV1,
  salt: string,
) => unknown[] = economy.localPayload;
const hash = (value: unknown) =>
  '0x' + bytesToHex(sha256(JSON.stringify(value)));
export const trackHash = hash(data);
export function seal(roundId: number, id: string, plan: StrategyPlan) {
  const salt = '0x' + bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const strategy = strategyOf(plan);
  const { trapType, primarySlot, fallbackSlot } = strategy;
  return {
    digest: hash(localPayload(roundId, trackHash, id, strategy, salt)),
    choice: { trapType, primarySlot, fallbackSlot, strategy, salt },
  };
}
export function validGrid(l: Lobby, g: Grid) {
  if (
    l.rulesVersion === 2 ||
    g.strategies !== undefined ||
    g.mkrBalances !== undefined
  ) {
    if (
      !g.strategies ||
      !g.mkrBalances ||
      Object.keys(g.mkrBalances).length !== l.players.length ||
      Object.keys(g.strategies).some((k) => !l.players.some((p) => p.id === k))
    )
      return false;
    for (const p of l.players) {
      const s = g.strategies[p.id];
      if (!s) {
        if (!p.dnf || g.mkrBalances[p.id] !== 0) return false;
      } else {
        try {
          if (budget - cost(s) !== g.mkrBalances[p.id]) return false;
        } catch {
          return false;
        }
      }
    }
  }
  if (
    l.phase !== 'resolving' ||
    g.mode !== l.mode ||
    g.roundId !== l.roundId ||
    g.trackHash !== trackHash ||
    l.trackHash !== trackHash ||
    (l.mode === 'local'
      ? g.txHash !== null
      : !g.txHash || g.chainRoundId !== l.chainRoundId) ||
    !Array.isArray(g.placements) ||
    !g.balances ||
    Object.keys(g.balances).length !== l.players.length
  )
    return false;
  const costs = new Map(l.players.map((p) => [p.id, 100]));
  let blocked = 0;
  for (const t of g.placements) {
    if (
      !t ||
      costs.get(t.playerId) !== 100 ||
      ![1, 2, 3].includes(t.trapType) ||
      typeof t.primary !== 'boolean' ||
      !Number.isInteger(t.slotId) ||
      t.slotId < 3 ||
      t.slotId > 14 ||
      blocked & (1 << t.slotId)
    )
      return false;
    const s = g.strategies?.[t.playerId];
    if (
      g.strategies &&
      (!s ||
        s.trapType !== t.trapType ||
        t.slotId !== (t.primary ? s.primarySlot : s.fallbackSlot))
    )
      return false;
    blocked |= 1 << t.slotId;
    costs.set(t.playerId, 100 - traps[t.trapType].cost);
  }
  let mask = data.startMask;
  for (let i = 1; i < data.gates.length; i++) {
    const edges = data.nextMasks.reduce(
      (n, e, j) => (mask & (1 << j) ? n | e : n),
      0,
    );
    mask = edges & ~(blocked >>> (3 * i));
  }
  return !!mask && l.players.every((p) => costs.get(p.id) === g.balances[p.id]);
}
