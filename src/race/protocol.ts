import type { Layout } from './adapter';
import type { CustomTrack } from './track';
export type Mode = 'local' | 'testnet';
export type Seat = {
  id: string;
  ready: boolean;
  wallet?: string;
  committed: boolean;
  revealed: boolean;
  dnf: boolean;
};
type Envelope = { version: 1; roundId: number; eventId: string };
export type Lobby = Envelope & {
  type: 'race:lobby';
  rulesVersion?: number;
  mode: Mode;
  trackId: string;
  trackHash: string;
  /** Present when the host drew the track. */
  track?: CustomTrack;
  phase:
    | 'lobby'
    | 'commit'
    | 'reveal'
    | 'resolving'
    | 'countdown'
    | 'racing'
    | 'finished';
  players: Seat[];
  deadline: number | null;
  serverNowMs: number;
  challenge: string;
  contract?: string;
  createdHash?: string;
  chainRoundId?: number;
};
export type Grid = Envelope &
  Economy &
  Omit<Layout, 'startsAtMs'> & {
    type: 'race:layout';
    mode: Mode;
    trackHash: string;
    txHash: string | null;
    chainRoundId?: number;
  };
export type Result = { playerId: string; elapsedMs?: number; dnf?: boolean };
export type Packet = Envelope &
  (
    | Lobby
    | Grid
    | { type: 'race:start'; startsAtMs: number; serverNowMs: number }
    | {
        type: 'race:verificationFailed';
        playerId: string;
        txHash?: string;
        reason?: 'expired' | 'invalid' | 'retry' | 'roster';
      }
    | {
        type: 'race:progress';
        nextGate: number;
        done?: boolean;
        playerId: string;
        elapsedMs: number;
      }
    | { type: 'race:finish'; standings: Result[]; reason: string }
    | {
        type: 'race:inventory';
        stock?: Stock;
        playerId: string;
        energy: number;
        shield: boolean;
        nitroAt: number;
        item: null | { itemId: string; kind: 'bomb' | 'shield' | 'boost' };
      }
    | { type: 'race:box'; boxId: number; respawnsAtMs: number }
    | {
        type: 'race:effect';
        targetId: string;
        actorId: string;
        effect: 'bomb' | 'nitro' | 'ice' | 'barrier' | 'absorbed' | 'mine';
        endsAtMs: number;
      }
  );

export type StrategyV1 = {
  engine: number;
  turbo: number;
  tires: number;
  armor: number;
  bombs: number;
  nitros: number;
  shields: number;
  trapType: 1 | 2 | 3;
  primarySlot: number;
  fallbackSlot: number;
};
export type StrategyPlan = Pick<
  StrategyV1,
  'trapType' | 'primarySlot' | 'fallbackSlot'
> & { strategy?: StrategyV1 };
export type Stock = Pick<StrategyV1, 'bombs' | 'nitros' | 'shields'>;
export type Economy = {
  strategies?: Record<string, StrategyV1>;
  mkrBalances?: Record<string, number>;
};
