import type { RoomClient } from '../lib/multiplayer';
import type { Adapter, Layout, Plan } from './adapter';
import type { Grid, Lobby, Mode, Packet, Result } from './protocol';
import { point, pose, trackId } from './track.ts';
import { seal, trackHash, validGrid } from './round.ts';
import { networkSession } from './networkSession.ts';

type Wallet = Awaited<
  ReturnType<typeof import('../../contracts/browser.mjs').connectWallet>
>;
const proofKey = (l: Lobby) =>
  l.phase === 'lobby'
    ? JSON.stringify(l.players.map((p) => p.wallet))
    : l.phase;
type Snapshot = {
  busy?: boolean;
  flags?: Lobby['players'];
  tx?: string;
  verifying?: boolean;
  lobby?: Lobby;
  layout?: Layout;
  results?: Result[];
  error?: string;
  reason?: string;
};
export class Network implements Adapter {
  client: RoomClient;
  mode: Mode;
  private snapshot: Snapshot = {};
  private listeners = new Set<() => void>();
  private seen = new Set<string>();
  private sealed?: ReturnType<typeof seal>;
  private grid?: Grid;
  private wallet?: Wallet;
  private plan?: Plan;
  private pending?: Grid;
  private proofs = new Map<string, string>();
  private polling = false;
  private offset = 0;
  private play?: (p: Packet) => void;
  private unsubscribe: () => void;
  names = new Map<string, string>();
  peer = '';
  hint = '';
  network = true;
  constructor(client: RoomClient, mode: Mode, name: string) {
    this.client = client;
    this.mode = mode;
    this.unsubscribe = client.listenRace((p) => {
      const state = client.getSnapshot();
      this.names.set(state.id, name);
      for (const peer of state.peers) this.names.set(peer.id, peer.name);
      this.receive(p);
    });
  }
  get id() {
    return this.client.getSnapshot().id;
  }
  get label() {
    return this.mode === 'local' ? 'YEREL SİMÜLASYON' : 'Monad Testnet';
  }
  get lobby() {
    return this.snapshot.lobby;
  }
  get count() {
    return this.lobby?.players.length ?? 0;
  }
  get deadline() {
    return this.lobby?.deadline ? this.lobby.deadline + this.offset : 0;
  }
  get spawn() {
    return point(
      0,
      ((this.lobby?.players.findIndex((p) => p.id === this.id) ?? 0) -
        (this.count - 1) / 2) *
        2.3,
    );
  }
  get host() {
    const peers = this.client.getSnapshot().peers;
    return (
      this.lobby?.players.find(
        (p) => p.id === this.id || peers.some((q) => q.id === p.id),
      )?.id === this.id
    );
  }
  read = () => this.snapshot;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private patch(change: Snapshot) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((fn) => fn());
  }
  send = (action: string, data: object = {}) => {
    if (this.lobby) this.client.sendRace(this.lobby.roundId, action, data);
  };
  private reset() {
    this.snapshot = {};
    this.grid = undefined;
    this.plan = undefined;
    this.wallet = undefined;
    this.pending = undefined;
    this.proofs.clear();
    this.sealed = undefined;
    this.play = undefined;
    this.seen.clear();
  }
  close = () => {
    this.unsubscribe();
    this.reset();
    this.names.clear();
  };
  prepare = (locked: boolean, plan: Plan) => {
    if (
      locked &&
      this.mode === 'testnet' &&
      this.lobby?.phase === 'lobby' &&
      this.wallet &&
      !this.plan
    ) {
      this.plan = { ...plan };
      this.send('ready', { ready: true, trackId });
    }
    if (
      locked &&
      this.lobby?.phase === 'lobby' &&
      !this.sealed &&
      this.mode === 'local'
    ) {
      this.sealed = seal(this.lobby.roundId, this.id, plan);
      this.send('ready', { ready: true, trackId });
    }
    return () => {};
  };
  get submitted() {
    return this.lobby ? this.proofs.get(proofKey(this.lobby)) : undefined;
  }
  async poll() {
    const l = this.lobby;
    if (
      !l ||
      !this.wallet ||
      this.polling ||
      l.chainRoundId === undefined ||
      !['commit', 'reveal', 'resolving'].includes(l.phase)
    )
      return;
    this.polling = true;
    try {
      const flags = await this.wallet.status(l);
      if (this.lobby === l) this.patch({ flags });
    } catch {
      if (this.lobby === l && !this.snapshot.error)
        this.patch({ error: 'Zincir durumu okunamadı. Yeniden deneniyor.' });
    } finally {
      this.polling = false;
    }
  }
  action = async () => {
    const l = this.lobby;
    if (!l || this.mode !== 'testnet' || this.snapshot.busy) return;
    const current = () =>
      this.lobby?.challenge === l.challenge && this.lobby?.phase === l.phase;
    this.patch({ busy: true, error: undefined });
    try {
      if (this.pending) {
        const g = this.pending;
        await this.wallet!.verify(l, g);
        if (current()) {
          this.grid = g;
          this.pending = undefined;
          this.send('ack', { trackHash });
        }
        return;
      }
      if (
        l.phase === 'lobby' &&
        !l.players.find((s) => s.id === this.id)?.wallet
      ) {
        const { connectWallet } = await import('../../contracts/browser.mjs');
        const wallet = await connectWallet(
          (window as Window & { ethereum?: unknown }).ethereum,
          import.meta.env.VITE_MONAD_CONTRACT,
          l,
          this.id,
        );
        if (current()) {
          this.wallet = wallet;
          this.send('wallet', wallet.proof);
        }
        return;
      }
      if (!this.wallet || !this.plan) throw Error('Cüzdan ve seçim gerekli.');
      const phase = l.phase;
      const key = proofKey(l);
      const hash =
        this.proofs.get(key) ??
        (await (phase === 'lobby'
          ? this.wallet.create(l)
          : this.wallet.act(l, this.plan)));
      if (!current()) return;
      this.proofs.set(key, hash);
      this.patch({ tx: hash });
      if (phase === 'lobby' || phase === 'resolving')
        this.send(phase === 'lobby' ? 'lock' : 'resolved', { txHash: hash });
      else void this.poll();
    } catch (error) {
      if (current())
        this.patch({
          error:
            error instanceof Error
              ? error.message.slice(0, 200)
              : 'İşlem doğrulanamadı.',
        });
    } finally {
      if (this.lobby?.challenge === l.challenge) {
        this.patch({ busy: false });
        if (this.pending && !current()) void this.action();
      }
    }
  };
  lock = () => {
    if (this.host && this.mode === 'testnet') void this.action();
    if (this.host && this.mode === 'local') this.send('lock');
  };
  private receive(p: Packet) {
    const l = this.lobby;
    if (p.type === 'race:lobby') {
      if (l && p.roundId < l.roundId) return;
      if (
        p.mode !== this.mode ||
        p.trackId !== trackId ||
        p.trackHash !== trackHash
      ) {
        this.patch({ error: 'Pist veya mod eşleşmiyor.' });
        return;
      }
      if (l && l.roundId !== p.roundId) this.reset();
    } else if (!l || l.roundId !== p.roundId) return;
    if (this.seen.has(p.eventId)) return;
    this.seen.add(p.eventId);
    if (p.type === 'race:lobby') {
      this.offset = Date.now() - p.serverNowMs;
      this.patch({ lobby: p });
      if (this.mode === 'local' && this.sealed && p.phase !== l?.phase) {
        if (p.phase === 'commit')
          this.send('commit', { digest: this.sealed.digest });
        if (p.phase === 'reveal') {
          this.send('reveal', this.sealed.choice);
          this.sealed = undefined;
        }
      }
    } else if (p.type === 'race:layout') {
      if (!validGrid(l!, p))
        return this.patch({ error: 'Yerleşim doğrulanamadı.' });
      if (l!.players.find((s) => s.id === this.id)?.dnf) return;
      if (this.mode === 'testnet') {
        this.pending = p;
        this.patch({ verifying: true });
        void this.action();
        return;
      }
      this.grid = p;
      this.send('ack', { trackHash });
    } else if (
      p.type === 'race:start' &&
      this.grid &&
      l?.phase === 'countdown' &&
      !this.snapshot.layout
    ) {
      this.offset = Date.now() - p.serverNowMs;
      this.client.updateLocal({
        ...this.client.getLocal()!,
        ...pose(this.spawn),
        speed: 0,
        wheelAngle: 0,
        braking: false,
      });
      this.patch({
        layout: { ...this.grid, startsAtMs: p.startsAtMs + this.offset },
      });
    } else if (p.type === 'race:verificationFailed' && p.playerId === this.id) {
      if (p.txHash && p.txHash !== this.submitted) return;
      const terminal = p.reason === 'expired' || p.reason === 'invalid';
      if (p.txHash && terminal && l?.phase === 'lobby')
        this.proofs.delete(proofKey(l));
      const errors = {
        expired:
          'Commit süresi doldu. Yeni tur için createRound işlemini tekrar onayla.',
        invalid:
          'İşlem veya tur bilgileri geçersiz. Kontratı ve oyuncuları kontrol et.',
        roster: 'Oyuncu listesi değişti. Herkes hazır olduğunda tekrar dene.',
        retry: 'Makbuz henüz doğrulanamadı. Aynı işlemi tekrar doğrula.',
      };
      this.patch({ error: errors[p.reason ?? 'retry'] });
    } else if (p.type === 'race:finish') {
      this.patch({ results: p.standings, reason: p.reason });
    } else this.play?.(p);
  }
  session: Adapter['session'] = (layout, state) =>
    networkSession(
      this.id,
      this.lobby!.players.map((p) => p.id),
      layout,
      state,
      this.offset,
      this.send,
      (fn) => {
        this.play = fn;
        return () => {
          if (this.play === fn) this.play = undefined;
        };
      },
    );
}
