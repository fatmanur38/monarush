import type { RoomClient } from '../../lib/multiplayer';
import type { Packet } from '../protocol';
import type { Vehicle } from '../../lib/car';

type Hit = Extract<Packet, { type: 'race:effect' }>['effect'];
type Driver = { lng: number; lat: number; heading: number; speed: number };
export type Source = {
  room?: RoomClient;
  driver: Driver;
  vehicle: () => Vehicle;
  round?: number;
  offset: number;
};
export const sources = new WeakMap<object, Source>();

// Listen before the course mounts: race:start carries the server clock.
export function register(map: object, source: Source) {
  sources.set(map, source);
  const off = source.room?.listenRace((p) => {
    if (
      (p.type === 'race:start' || p.type === 'race:lobby') &&
      (source.round === undefined || p.roundId >= source.round)
    ) {
      source.round = p.roundId;
      source.offset = Date.now() - p.serverNowMs;
    }
  });
  return () => {
    off?.();
    sources.delete(map);
  };
}

export class Feed {
  next = 1;
  private seen = new Set<string>();
  private off?: () => void;
  connect(
    source: Source,
    hit: (kind: Hit, end: number, actorId: string) => void,
    progress: (next: number) => void,
  ) {
    this.off = source.room?.listenRace((p) => {
      if (p.type !== 'race:progress' && p.type !== 'race:effect') return;
      if (source.round !== undefined && p.roundId !== source.round) return;
      const id = source.room!.getSnapshot().id;
      if (!id || this.seen.has(p.eventId)) return;
      if (p.type === 'race:progress') {
        if (p.playerId !== id || p.nextGate - 1 <= this.next) return;
        this.next = p.nextGate - 1;
        progress(this.next);
      } else {
        if (p.targetId !== id || p.endsAtMs + source.offset <= Date.now())
          return;
        hit(p.effect, p.endsAtMs + source.offset, p.actorId);
      }
      this.seen.add(p.eventId);
    });
  }
  close() {
    this.off?.();
    this.off = undefined;
    this.seen.clear();
    this.next = 1;
  }
}
