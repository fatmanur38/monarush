import type { Snapshot, Row } from '../../../contracts/billboards/adapter.mjs';
import { zones, creatives } from './catalog.ts';

export function active(row: Row | undefined, now: number) {
  return row &&
    row.endTime > now &&
    creatives.some((c) => c.id === row.creativeId)
    ? row
    : undefined;
}
export function faces(rows: Row[], now: number) {
  return zones.map(
    (zone, i) => active(rows[i], now)?.creativeId ?? zone.fallback,
  );
}
type View = {
  status: 'offline' | 'loading' | 'ready' | 'error';
  rows: Row[];
  now: number;
};
export function createFeed(read?: () => Promise<Snapshot>) {
  let state: View = { status: read ? 'loading' : 'offline', rows: [], now: 0 };
  const listeners = new Set<() => void>();
  let polling: ReturnType<typeof setInterval>,
    clock: ReturnType<typeof setInterval>;
  let epoch = 0,
    base = 0,
    request = 0;
  function emit() {
    listeners.forEach((fn) => fn());
  }
  async function refresh() {
    if (!read || !listeners.size) return;
    const token = ++request;
    try {
      const { rows, timestamp } = await read();
      if (token !== request) return;
      base = performance.now();
      epoch = timestamp;
      state = { rows, now: timestamp, status: 'ready' };
    } catch {
      if (token !== request) return;
      state = { status: 'error', rows: [], now: 0 };
    }
    emit();
  }
  function subscribe(fn: () => void) {
    listeners.add(fn);
    if (listeners.size === 1 && read) {
      void refresh();
      polling = setInterval(() => void refresh(), 20000);
      clock = setInterval(() => {
        if (state.status !== 'ready') return;
        const now = epoch + Math.floor((performance.now() - base) / 1000);
        if (now !== state.now) {
          state = { ...state, now };
          emit();
        }
      }, 1000);
    }
    return () => {
      listeners.delete(fn);
      if (!listeners.size) {
        request++;
        clearInterval(polling);
        clearInterval(clock);
        state = { status: read ? 'loading' : 'offline', rows: [], now: 0 };
      }
    };
  }
  return { subscribe, refresh, get: () => state };
}
const address = import.meta.env?.VITE_BILLBOARD_MARKET_CONTRACT?.trim();
let connection:
  | ReturnType<
      typeof import('../../../contracts/billboards/adapter.mjs').market
    >
  | undefined;
export async function connectMarket() {
  if (!address) throw Error('Kontrat yapılandırılmadı.');
  if (!connection)
    connection = (
      await import('../../../contracts/billboards/adapter.mjs')
    ).market(address);
  return connection;
}
export const feed = createFeed(
  address ? async () => (await connectMarket()).read() : undefined,
);
