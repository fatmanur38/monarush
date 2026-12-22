import { clears } from '../../server/route.mjs';
import { relative, standard, type Pos } from './track.ts';
import { traps, type Plan, type Kit, type Layout, type Connect } from './adapter.ts';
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
export const localAdapter: Connect = (room, id, peer, course = standard) => {
  const { gates, trackId } = course;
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
    count: peer ? 2 : 1,
    deadline: Date.now() + 20000,
    course,
    spawn: peer ? course.at(course.marks[0], id < peer ? -1.15 : 1.15) : gates[0],
    session(layout, state) {
      const kit: Kit = equipment(link, layout, state, course);
      let next = 1,
        finish = 0,
        other = 0,
        opponent = 1,
        opponentDistance = Infinity,
        lastReport = 0;
      const off = link.listen((e) => {
        if (e.type === 'race:progress' && e.nextGate) {
          opponent = e.nextGate;
          opponentDistance = e.distance ?? Infinity;
        }
        if (e.type === 'race:finish' && e.elapsedMs) other = e.elapsedMs;
      });
      return {
        kit,
        close() {
          kit.off();
          off();
        },
        move(prev, now) {
          if (finish) return;
          kit.move(prev, now);
          if (
            clears(
              relative(prev, gates[next]),
              relative(state, gates[next]),
              course,
            )
          ) {
            lastReport = 0;
            kit.next = next + 1;
            if (++next === gates.length) {
              finish = now - layout.startsAtMs;
              link.send({ type: 'race:finish', elapsedMs: finish });
            }
          }
        },
        read(now) {
          const target = relative(
            state,
            gates[Math.min(next, gates.length - 1)],
          );
          const distance = Math.hypot(target.along, target.side);
          const tie = id > peer;
          const behind =
            opponent > next ||
            (opponent === next &&
              (opponentDistance < distance ||
                (opponentDistance === distance && tie)));
          const rank =
            peer &&
            (other
              ? !finish || other < finish || (other === finish && tie)
              : !finish && behind)
              ? 2
              : 1;
          if (
            peer &&
            !finish &&
            now >= layout.startsAtMs &&
            now - lastReport >= 150
          ) {
            link.send({
              type: 'race:progress',
              nextGate: next,
              elapsedMs: now - layout.startsAtMs,
              distance,
            });
            lastReport = now;
          }
          return { next, finish, other, rank };
        },
      };
    },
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
