import type { Lobby, Grid, Seat } from '../src/race/protocol'
import type { Plan } from '../src/race/adapter'

export function connectWallet(provider: unknown, address: string, lobby: Lobby, id: string): Promise<{
  proof: {wallet: string; signature: string}
  create(lobby: Lobby): Promise<string>
  status(lobby: Lobby): Promise<Seat[]>
  act(lobby: Lobby, plan: Plan): Promise<string>
  verify(lobby: Lobby, grid: Grid): Promise<void>
}>
