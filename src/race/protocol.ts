import type { Layout } from './adapter';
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
  mode: Mode;
  trackId: string;
  trackHash: string;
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
        playerId: string;
        elapsedMs: number;
      }
    | { type: 'race:finish'; standings: Result[]; reason: string }
    | {
        type: 'race:inventory';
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
