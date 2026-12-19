import { trackId, type Pos } from './track.ts';
import { traps, type Plan, type Layout, type Connect } from './adapter.ts';
import { equipment } from './effects/items.ts';
export type Packet = {
  type: `race:${string}`;
  version: 1;
  roundId: string;
  eventId: string;
  playerId: string;
  trackId: string;
  ready?: boolean;
  plan?: Plan;
  layout?: Layout;
  elapsedMs?: number;
  nextGate?: number;
  distance?: number;
  effect?: string;
  position?: Pos;
  boxId?: number;
  endsAtMs?: number;
};
export interface LocalBus {
  id: string;
  peer: string;
  roundId: string;
  send: (payload: Pick<Packet, 'type'> & Partial<Packet>) => void;
  listen: (fn: (event: Packet) => void) => () => void;
}
// Only tabs of the same origin/profile participate. No chain or server authority.
export const localAdapter: Connect = (room, id, peer) => {
  const channel = peer
    ? new BroadcastChannel('monarush-v1-numeric-' + room)
    : null;
  const bus = new EventTarget();
  const adapter: LocalBus = {
    id,
    peer,
    roundId: crypto.randomUUID(),
    send(payload) {
      channel?.postMessage({
        ...payload,
        playerId: id,
        trackId,
        roundId: adapter.roundId,
        eventId: crypto.randomUUID(),
        version: 1,
      });
    },
    listen(fn) {
      const receive = (e: Event) => fn((e as MessageEvent<Packet>).data);
      bus.addEventListener('packet', receive);
      return () => bus.removeEventListener('packet', receive);
    },
  };
  if (channel)
    channel.onmessage = ({ data }) => {
      if (
        data.playerId === peer &&
        data.trackId === trackId &&
        data.version === 1 &&
        (data.type === 'race:ready' || data.roundId === adapter.roundId)
      )
        bus.dispatchEvent(new MessageEvent('packet', { data }));
    };
  const link = adapter;
  return {
    id,
    peer,
    label: 'Yerel simülasyon',
    hint: ' · Aynı profilde iki sekme',
    close: () => channel?.close(),
    equipment: (layout, state) => equipment(link, layout, state),
    progress: (nextGate, elapsedMs, distance) =>
      link.send({ type: 'race:progress', nextGate, elapsedMs, distance }),
    finish: (elapsedMs) => link.send({ type: 'race:finish', elapsedMs }),
    watch: (progress, finish) =>
      link.listen((e) => {
        if (e.type === 'race:progress' && e.nextGate)
          progress(e.nextGate, e.distance ?? Infinity);
        if (e.type === 'race:finish' && e.elapsedMs) finish(e.elapsedMs);
      }),
    prepare(locked, plan, setOther, start) {
      const { id, peer } = link;
      if (!peer) {
        if (locked) start(mockLayout([[id, plan]]));
        return () => {};
      }
      // The lower player ID supplies the round ID. Share a plan only once both lock.
      const host = id < peer;
      const ready = () => link.send({ type: 'race:ready', ready: locked });
      ready();
      const timer = setInterval(ready, 500);
      const off = link.listen((e) => {
        if (e.type === 'race:ready') {
          setOther(!!e.ready);
          if (!host) link.roundId = e.roundId;
          if (locked && e.ready && !host)
            link.send({ type: 'race:reveal', plan });
        }
        if (locked && host && e.type === 'race:reveal' && e.plan) {
          const layout = mockLayout([
            [id, plan],
            [peer, e.plan],
          ]);
          link.send({ type: 'race:layout', layout });
          start(layout);
        }
        if (!host && locked && e.type === 'race:layout' && e.layout)
          start(e.layout);
      });
      return () => {
        clearInterval(timer);
        off();
      };
    },
  };
};
export function mockLayout(plans: [string, Plan][]): Layout {
  const placements: Layout['placements'] = [],
    balances: Layout['balances'] = {};
  for (const [id, p] of plans) {
    const slotId = placements.some((t) => t.slotId === p.primarySlot)
      ? p.fallbackSlot
      : p.primarySlot;
    placements.push({
      playerId: id,
      trapType: p.trapType,
      slotId,
      primary: slotId === p.primarySlot,
    });
    balances[id] = 100 - traps[p.trapType].cost;
  }
  return { placements, balances, startsAtMs: Date.now() + 3300 };
}
