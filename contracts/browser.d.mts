import type { Lobby, Grid, Seat, StrategyPlan } from '../src/race/protocol';

export function connectWallet(
  provider: unknown,
  address: string,
  lobby: Lobby,
  id: string,
): Promise<{
  proof: { wallet: string; signature: string };
  create(lobby: Lobby): Promise<string>;
  status(lobby: Lobby): Promise<Seat[]>;
  act(lobby: Lobby, plan: StrategyPlan): Promise<string>;
  verify(lobby: Lobby, grid: Grid): Promise<void>;
}>;
