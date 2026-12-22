import type {Vehicle} from './car';
import type { Mode, Packet } from '../race/protocol';
import type { Bump } from './carContact';
import type { CustomTrack } from '../race/track.ts';
export interface PlayerState {
  lng: number;
  lat: number;
  heading: number;
  speed: number;
  wheelAngle: number;
  braking: boolean;
  vehicle?:Vehicle;
  horn?: boolean;
  flash?: boolean;
  highBeam?: boolean;
  held?: boolean;
  /** When this pose was drawn, in ms on the sender's own clock. */
  t?: number;
}
export interface Peer {
  id: string;
  name: string;
  state: PlayerState;
}
export interface RoomSnapshot {
  status: 'offline' | 'connecting' | 'online' | 'reconnecting' | 'error';
  notice?: string;
  room: string;
  id: string;
  peers: Peer[];
  error: string;
  spawn: PlayerState | null;
}
const initial = (): RoomSnapshot => ({
  status: 'offline',
  room: '',
  id: '',
  peers: [],
  error: '',
  spawn: null,
});

export function multiplayerURL(
  page: string,
  configured = import.meta.env?.VITE_MULTIPLAYER_URL,
): string {
  const source = new URL(page);
  const endpoint = configured?.trim();
  if (!endpoint) {
    const url = new URL('/multiplayer', source);
    url.protocol = source.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.href;
  }
  const url = new URL(endpoint);
  if (
    !/^wss?:\/\/[^/?#@\s]+\/multiplayer$/i.test(endpoint) ||
    url.pathname !== '/multiplayer' ||
    url.username ||
    url.password ||
    (source.protocol === 'https:' && url.protocol !== 'wss:')
  ) {
    throw Error('Geçersiz WebSocket adresi');
  }
  return url.href;
}

/** One socket survives map changes; pose messages stay independent of React frames. */
export class RoomClient {
  private mode?: Mode;
  private raceListeners = new Set<(packet: Packet) => void>();
  listenRace = (fn: (packet: Packet) => void) => {
    this.raceListeners.add(fn);
    return () => {
      this.raceListeners.delete(fn);
    };
  };
  sendRace(roundId: number, action: string, body: object = {}) {
    if (!this.mode || this.socket?.readyState !== WebSocket.OPEN) return;
    if (this.mode === 'testnet' && ['commit', 'reveal'].includes(action))
      return;
    const eventId = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (v) => v.toString(16).padStart(2, '0'),
    ).join('');
    this.socket.send(
      JSON.stringify({
        ...body,
        type: 'race:' + action,
        version: 1,
        roundId,
        eventId,
      }),
    );
  }
  /** Quickest recent round trip in ms, about the age of a peer's quickest
   * packets. Later ones are recognised by their timestamps, so a passing delay
   * must not move the other cars. */
  latency = 80;
  private trips: number[] = [];
  /** Racers past the finish line. Their parked cars must not block it. */
  readonly finished = new Set<string>();
  private bumpListeners = new Set<(bump: Bump) => void>();
  listenBump = (fn: (bump: Bump) => void) => {
    this.bumpListeners.add(fn);
    return () => {
      this.bumpListeners.delete(fn);
    };
  };
  sendBump = (to: string, bump: Bump) => {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify({ type: 'bump', to, ...bump }));
  };
  private ping(socket: WebSocket) {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ type: 'ping', t: performance.now() }));
  }
  private snapshot = initial();
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private wake?: ReturnType<typeof setTimeout>;
  private timeout?: ReturnType<typeof setTimeout>;
  private wanted = false;
  private clearWait() {
    clearTimeout(this.wake);
    clearTimeout(this.timeout);
    clearTimeout(this.retry);
  }
  private waitForWelcome() {
    this.clearWait();
    this.wake = setTimeout(() => {
      this.change({
        notice:
          'Sunucu uyanıyor olabilir. İlk bağlantı yaklaşık bir dakika sürebilir.',
      });
    }, 4000);
    this.timeout = setTimeout(() => {
      this.wanted = false;
      this.clearWait();
      const socket = this.socket;
      this.socket = null;
      socket?.close();
      this.change({
        status: 'error',
        notice: '',
        error: 'Bağlantı zaman aşımına uğradı. Tekrar dene.',
      });
    }, 75000);
  }
  private posed?: ReturnType<typeof setTimeout>;
  private name = '';
  private local: PlayerState | null = null;
  private attempt = 0;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.snapshot;
  private change(patch: Partial<RoomSnapshot>) {
    clearTimeout(this.posed);
    this.posed = undefined;
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }
  private access?: {
    account(): string | undefined;
    sign(message: string, room: string, id: string): Promise<string>;
  };
  private waitingForVehicle = false;
  constructor(access?: RoomClient['access']) { this.access = access; }
  private authorizeCar() {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN || this.snapshot.status !== 'online') return;
    this.waitingForVehicle = this.vehicle === 'linea';
    if (!this.waitingForVehicle) {
      socket.send(JSON.stringify({type:'vehicle:clear'}));
      return;
    }
    const address = this.access?.account();
    if (!address) return this.fallbackCar();
    socket.send(JSON.stringify({type:'vehicle:request',address}));
  }
  private fallbackCar() {
    this.selectVehicle('rio');
    this.change({notice:'Araç doğrulanamadı. Ücretsiz araç seçildi.'});
  }
  private vehicle:Vehicle = 'rio';
  getVehicle=()=>this.vehicle;
  selectVehicle=(vehicle:Vehicle)=>{
    if (vehicle === this.vehicle) return;
    this.vehicle=vehicle;
    this.authorizeCar();
    if(this.local)this.updateLocal(this.local);
    this.change({});
  };
  /** `at` is the moment the pose belongs to, on the performance clock. */
  updateLocal = (state: PlayerState, at = performance.now()) => {
    this.local = {
      t: Math.round(at * 10) / 10,
      lng: state.lng,
      lat: state.lat,
      heading: state.heading,
      speed: state.speed,
      wheelAngle: state.wheelAngle,
      braking: state.braking,
      vehicle:this.vehicle,
      horn: !!state.horn, flash: !!state.flash, highBeam: !!state.highBeam,
      ...(state.held ? { held: true } : {}),
    };
  };
  getLocal = () => this.local;
  private sent?: PlayerState;
  /** The pose to send now. Repeating a moving car's last pose would tell the
   * others it had stopped, so a short stall of this page sends nothing. */
  private outgoing() {
    const { local } = this;
    if (!local || local !== this.sent) return (this.sent = local ?? undefined);
    const now = performance.now();
    if (local.speed && !local.held && now - local.t! < 300) return;
    return { ...local, speed: 0, t: Math.round(now * 10) / 10 };
  }
  private track?: CustomTrack;
  /** `track` replaces the standard one in a local race. */
  create(name: string, mode?: Mode, track?: CustomTrack) {
    this.track = track && { path: track.path, name: track.name };
    if (!this.local) {
      this.change({
        status: 'error',
        error: 'Harita yüklenince sürüşteyken oda oluşturabilirsin.',
      });
      return;
    }
    this.connect(name, '', true, mode);
  }
  join(name: string, code: string, mode?: Mode) {
    if (!/^[A-Fa-f0-9]{8}$/.test(code.trim())) {
      this.change({ status: 'error', error: '8 karakterli oda kodunu gir.' });
      return;
    }
    this.connect(name, code.trim().toUpperCase(), false, mode);
  }
  private connect(name: string, room: string, create: boolean, mode?: Mode) {
    if (
      this.wanted &&
      this.snapshot.status === 'connecting' &&
      room === this.snapshot.room &&
      mode === this.mode &&
      this.name === name.trim().slice(0, 24)
    )
      return;
    this.leave();
    this.mode = mode;
    this.name = name.trim().slice(0, 24);
    if (!this.name) {
      this.change({ status: 'error', error: 'Oyuncu adını yaz.' });
      return;
    }
    this.wanted = true;
    this.attempt = 0;
    this.change({ status: 'connecting', room, error: '' });
    this.waitForWelcome();
    this.open(create);
  }
  private open(create: boolean) {
    let socket: WebSocket;
    try {
      socket = new WebSocket(multiplayerURL(window.location.href));
    } catch {
      this.wanted = false;
      this.clearWait();
      this.change({
        status: 'error',
        error: 'Çok oyunculu sunucu adresi geçersiz. HTTPS için WSS gerekir.',
      });
      return;
    }
    let opened = false;
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      opened = true;
      socket.send(
        JSON.stringify({
          type: 'join',
          ...(this.mode ? { race: true, mode: this.mode } : {}),
          name: this.name,
          room: this.snapshot.room,
          create,
          ...(create && this.mode === 'local' && this.track ? { track: this.track } : {}),
          state: this.local,
        }),
      );
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (this.mode && data?.type?.startsWith('race:')) {
        if (
          data.version === 1 &&
          Number.isSafeInteger(data.roundId) &&
          data.roundId >= 0 &&
          typeof data.eventId === 'string' &&
          data.eventId.length > 0 &&
          data.eventId.length <= 64
        ) {
          if (data.type === 'race:start' || data.type === 'race:lobby') this.finished.clear();
          if (data.type === 'race:progress' && data.done)
            this.finished.add(data.playerId);
          for (const fn of this.raceListeners) fn(data);
        }
      } else if (data.type === 'pong') {
        const trip = performance.now() - data.t;
        if (trip >= 0) {
          this.trips = [...this.trips.slice(-7), Math.min(400, trip)];
          this.latency = Math.min(...this.trips);
        }
      } else if (data.type === 'bump') {
        for (const fn of this.bumpListeners) fn(data);
      } else if (data.type === 'welcome') {
        this.clearWait();
        this.attempt = 0;
        if (!create) this.updateLocal(data.spawn);
        this.change({
          status: 'online',
          notice: '',
          room: data.room,
          id: data.id,
          spawn: create ? null : data.spawn,
          peers: data.players.filter((p: Peer) => p.id !== data.id),
          error: '',
        });
        if (this.vehicle === 'linea') this.authorizeCar();
        this.finished.clear();
        let beat = 0;
        this.trips = [];
        this.sent = undefined;
        this.timer = setInterval(() => {
          const state = this.outgoing();
          if (
            state &&
            socket.readyState === WebSocket.OPEN &&
            socket.bufferedAmount < 8192
          )
            socket.send(JSON.stringify({ type: 'state', state }));
          if (beat++ % 20 === 0) this.ping(socket);
        }, 100);
      } else if (data.type === 'vehicle:challenge' && this.waitingForVehicle && this.access) {
        this.waitingForVehicle = false;
        void this.access.sign(data.message, this.snapshot.room, this.snapshot.id)
          .then(signature => {
            if (socket === this.socket && this.vehicle === 'linea' && socket.readyState === WebSocket.OPEN)
              socket.send(JSON.stringify({type:'vehicle:proof',signature}));
          }).catch(() => { if (socket === this.socket) this.fallbackCar(); });
      } else if (data.type === 'vehicle:result' && !data.ok) {
        this.fallbackCar();
      } else if (data.type === 'state') {
        // Nine peers send 90 poses a second. Drawing reads them every frame;
        // the interface only needs to hear about them now and then.
        this.snapshot = {
          ...this.snapshot,
          peers: this.snapshot.peers.map((p) =>
            p.id === data.id ? { ...p, state: data.state } : p,
          ),
        };
        this.posed ??= setTimeout(() => {
          this.posed = undefined;
          this.change({});
        }, 50);
      } else if (data.type === 'joined') {
        this.change({
          peers: [
            ...this.snapshot.peers.filter((p) => p.id !== data.player.id),
            data.player,
          ],
        });
      } else if (data.type === 'left') {
        this.change({
          peers: this.snapshot.peers.filter((p) => p.id !== data.id),
        });
      } else if (data.type === 'error') {
        this.wanted = false;
        this.clearWait();
        this.change({
          status: 'error',
          notice: '',
          error: data.message,
          peers: [],
        });
      }
    };
    socket.onerror = () => {};
    socket.onclose = () => {
      if (this.socket !== socket) return;
      clearInterval(this.timer);
      this.socket = null;
      if (!this.wanted) return;
      const online = this.snapshot.status === 'online';
      // Never replay a possibly accepted create request or silently change race seats.
      if ((online && this.mode) || (opened && !online) || this.attempt >= 5) {
        this.wanted = false;
        this.clearWait();
        this.change({
          status: 'error',
          peers: [],
          notice: '',
          error: online
            ? 'Sunucu bağlantısı kesildi. Menüden yeniden katıl.'
            : 'Çok oyunculu sunucuya bağlanılamadı. Tekrar dene.',
        });
        return;
      }
      if (online) this.waitForWelcome();
      const reconnect = online || this.snapshot.status === 'reconnecting';
      const delay = (reconnect ? 1000 : 2000) * 2 ** this.attempt++;
      this.change({
        status: reconnect ? 'reconnecting' : 'connecting',
        peers: [],
        notice: reconnect
          ? 'Sunucu bağlantısı kesildi. Yeniden bağlanılıyor…'
          : 'Sunucu uyanıyor olabilir. Yeniden bağlanılıyor…',
      });
      this.retry = setTimeout(() => {
        if (this.wanted) this.open(online ? false : create);
      }, delay);
    };
  }
  leave = () => {
    this.mode = undefined;
    this.wanted = false;
    clearInterval(this.timer);
    this.clearWait();
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.change(initial());
  };
}
