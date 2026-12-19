import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import { traps, type Plan } from './adapter.ts';
import type { Grid, Lobby } from './protocol.ts';
import data from '../../server/track.json' with { type: 'json' };

const hash = (value: unknown) =>
  '0x' + bytesToHex(sha256(JSON.stringify(value)));
export const trackHash = hash(data);
export function seal(roundId: number, id: string, plan: Plan) {
  const salt = '0x' + bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  return {
    digest: hash([
      roundId,
      trackHash,
      id,
      plan.trapType,
      plan.primarySlot,
      plan.fallbackSlot,
      salt,
    ]),
    choice: { ...plan, salt },
  };
}
export function validGrid(l: Lobby, g: Grid) {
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
