import { trackId, type Pos } from './track.ts';
export const costs = { Mayın: 10, Buz: 15, Bariyer: 20 };
export type Plan = { kind: keyof typeof costs; main: string; backup: string };
export type Layout = {
  placements: { slotId: string; kind: Plan['kind'] }[];
  balances: Record<string, number>;
  startsAtMs: number;
};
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
export interface Adapter {
  id: string;
  peer: string;
  roundId: string;
  send: (payload: Pick<Packet, 'type'> & Partial<Packet>) => void;
  listen: (fn: (event: Packet) => void) => () => void;
}
// Only tabs of the same origin/profile participate. No chain or server authority.
export function localAdapter(room: string, id: string, peer: string) {
  const channel = peer ? new BroadcastChannel('monarush-' + room) : null;
  const bus = new EventTarget();
  const adapter: Adapter = {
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
  return Object.assign(adapter, { close: () => channel?.close() });
}
export function mockLayout(plans: [string, Plan][]): Layout {
  const placements: Layout['placements'] = [],
    balances: Layout['balances'] = {};
  for (const [id, p] of plans) {
    const slotId = placements.some((t) => t.slotId === p.main)
      ? p.backup
      : p.main;
    placements.push({ kind: p.kind, slotId });
    balances[id] = 100 - costs[p.kind];
  }
  return { placements, balances, startsAtMs: Date.now() + 3300 };
}
