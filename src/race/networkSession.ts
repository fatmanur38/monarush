import type { BikeState } from '../lib/BikeController';
import { stockFrom, itemForKey } from './strategy/stock.ts';
import { modifiers, validStrategy } from './strategy/model.ts';
import { topSpeed, tuneForRace } from '../lib/drivePhysics.ts';
import { traps, type Layout, type Session } from './adapter.ts';
import { relative, standard, type Course } from './track.ts';
import type { Packet } from './protocol.ts';

type Inventory = Extract<Packet, { type: 'race:inventory' }>;
export function networkSession(
  id: string,
  ids: string[],
  layout: Layout,
  s: BikeState,
  offset: number,
  send: (action: string, data: object) => void,
  listen: (fn: (p: Packet) => void) => () => void,
  { boxes, gates, slots }: Course = standard,
): Session {
  const strategy = layout.strategies?.[id];
  const confirmed = validStrategy(strategy) ? strategy : undefined;
  let stock = stockFrom(confirmed);
  const clearTuning = tuneForRace(
    s,
    confirmed ? modifiers(confirmed) : undefined,
  );
  const available = boxes.map(() => 0);
  const progress = new Map<
    string,
    Extract<Packet, { type: 'race:progress' }>
  >();
  const names = { bomb: 'Bomba', shield: 'Kalkan', boost: 'Nitro' };
  const labels = {
    mine: 'Mayın',
    ice: 'Buz',
    barrier: 'Bariyer',
    absorbed: 'Kalkan korudu',
    bomb: 'Bomba',
    nitro: 'Nitro',
  };
  let inventory: Inventory | undefined,
    used = 0,
    boost = 0,
    ice = 0,
    slow = 0,
    notice = '',
    until = 0,
    last = 0,
    retry = 0;
  const unsubscribe = listen((p) => {
    if (p.type === 'race:progress') {
      progress.set(p.playerId, p);
      if (p.playerId === id && p.nextGate === gates.length + 1) clearTuning();
    }
    if (p.type === 'race:box') available[p.boxId] = p.respawnsAtMs + offset;
    if (p.type === 'race:inventory' && p.playerId === id) {
      if (inventory?.item && !p.item) used++;
      // Older packets carry only box and energy changes. Never debit on keydown.
      const next = stockFrom('stock' in p ? p.stock : undefined);
      if (next) {
        if (stock) {
          for (const key of ['bombs', 'shields', 'nitros'] as const)
            used += Math.max(0, stock[key] - next[key]);
        }
        stock = next;
      }
      inventory = p;
    }
    if (
      p.type !== 'race:effect' ||
      p.targetId !== id ||
      p.endsAtMs + offset <= Date.now()
    )
      return;
    notice = labels[p.effect];
    until = p.endsAtMs + offset;
    if (p.effect === 'nitro') boost = until;
    else if (p.effect === 'ice') ice = until;
    else if (p.effect !== 'absorbed') {
      s.speed *= p.effect === 'barrier' ? 0.1 : 0.38;
      slow = until;
    }
  });
  const off = () => {
    clearTuning();
    unsubscribe();
  };
  const kit: Session['kit'] = {
    off,
    available,
    traps: layout.placements.map((t) => ({
      ...slots.find((q) => q.slotId === t.slotId)!,
      active: true,
      kind: traps[t.trapType].name,
    })),
    key(code) {
      const itemId = itemForKey(code, stock, inventory?.item?.itemId);
      if (itemId) send('use', { itemId });
    },
    move(_, now) {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (now < boost) s.speed = Math.min(topSpeed(s), s.speed + 17 * dt);
      if (now < ice) s.slip = 0.22;
      if (now < slow) s.speed *= Math.exp(-dt);
      if (inventory?.item || now < retry) return;
      boxes.forEach((b, boxId) => {
        const { along, side } = relative(s, b);
        if (now >= available[boxId] && Math.hypot(along, side) <= 6) {
          retry = now + 100;
          send('pickup', { boxId });
        }
      });
    },
    read: (now) => ({
      stock,
      item: inventory?.item ? names[inventory.item.kind] : '',
      energy: inventory?.energy ?? layout.balances[id],
      shield: !!inventory?.shield,
      used,
      boost: now < boost,
      notice: now < until ? notice : '',
      wait: Math.max(
        0,
        Math.ceil(((inventory?.nitroAt || 0) + offset - now) / 1000),
      ),
    }),
  };
  return {
    kit,
    move: kit.move,
    close: off,
    read() {
      const me = progress.get(id);
      const next = (me?.nextGate ?? 1) - 1;
      const order = ids.slice().sort((a, b) => {
        const x = progress.get(a),
          y = progress.get(b);
        return (
          (y?.nextGate ?? 1) - (x?.nextGate ?? 1) ||
          (x?.elapsedMs ?? 0) - (y?.elapsedMs ?? 0)
        );
      });
      return {
        next,
        finish: next === gates.length ? me!.elapsedMs : 0,
        other: 0,
        rank: order.indexOf(id) + 1,
      };
    },
  };
}
