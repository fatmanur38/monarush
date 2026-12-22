import type { StrategyV1, Stock } from './strategy/model';
export type { StrategyV1 } from './strategy/model';
import type { Course, Pos } from './track';
import type { BikeState } from '../lib/BikeController';

export const traps = {
  1: { name: 'Mayın', cost: 10 },
  2: { name: 'Buz', cost: 15 },
  3: { name: 'Bariyer', cost: 20 },
} as const;
export type TrapType = keyof typeof traps;
export type Plan = {
  strategy?: StrategyV1 & { trapType: TrapType };
  trapType: TrapType;
  primarySlot: number;
  fallbackSlot: number;
};
export type Layout = {
  strategies?: Record<string, StrategyV1>;
  placements: {
    playerId: string;
    slotId: number;
    trapType: TrapType;
    primary: boolean;
  }[];
  balances: Record<string, number>;
  startsAtMs: number;
};
export interface Kit {
  move: (prev: BikeState, now: number) => void;
  key: (code: string) => void;
  available: number[];
  /** Next gate in a race without a server. */
  next?: number;
  traps: (Pos & { kind: string; active: boolean })[];
  off: () => void;
  read: (now: number) => {
    stock?: Stock;
    item: string;
    energy: number;
    shield: boolean;
    used: number;
    boost: boolean;
    notice: string;
    wait: number;
  };
}
export interface Session {
  kit: Kit;
  move: (prev: BikeState, now: number) => void;
  read: (now: number) => {
    next: number;
    finish: number;
    other: number;
    rank: number;
  };
  close: () => void;
}
export interface Adapter {
  network?: boolean;
  count: number;
  deadline: number;
  course: Course;
  spawn: Pos;
  id: string;
  peer: string;
  label: string;
  hint: string;
  close: () => void;
  prepare: (
    locked: boolean,
    plan: Plan,
    ready: (value: boolean) => void,
    start: (layout: Layout) => void,
  ) => () => void;
  session: (layout: Layout, state: BikeState) => Session;
}
export type Connect = (
  room: string,
  id: string,
  peer: string,
  course?: Course,
) => Adapter;
