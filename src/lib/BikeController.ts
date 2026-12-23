import { cityCells } from './cityCells';
import type { District } from './district';
import type { Map as MlMap } from 'maplibre-gl';
import { ChaseCamera } from './chaseCamera';
import { RoadNetwork } from './roads';
import { Obstacles } from './obstacles';
import { CarContacts, type Bump } from './carContact';
import { HeadlightFlash } from './headlightFlash';
import { EngineSound } from './engineSound';
import { drive, driftAngle, topSpeed, hitWall, stopped, type Motion } from './drivePhysics';

export interface BikeState extends Motion {
  lng: number;
  lat: number;
  street?: string;
  horn: boolean;
  flash: boolean;
  highBeam: boolean;
  held?: boolean;
}

const M_PER_DEG_LAT = 111_320;
const mPerDegLng = (lat: number) => M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
const STEP = 1 / 120;
const DRIVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'r', 'q', 'e', 'c', 'v']);

export class BikeController {
  state: BikeState;
  private headlights = new HeadlightFlash();
  private hornInputs = new Set<string>();
  private keys = new Set<string>();
  // Held apart from the keyboard: a finger resting on the pedal has no key
  // repeat to press it again when the countdown ends.
  private touches = new Set<string>();
  private touchSteer = 0;
  private raf = 0;
  private last = 0;
  private elapsed = 0;
  private camera: ChaseCamera;
  private cameraHeading = 0;
  private map: MlMap;
  private onMove?: (s: BikeState, at?: number) => void;
  private road: RoadNetwork;
  readonly obstacles: Obstacles;
  readonly contacts = new CarContacts();
  private engine = new EngineSound();
  private snapped = false;
  private landmark?: [number,number];
  private paused = false;

  setPaused(paused: boolean) {
    this.paused = paused;
    this.state.held = paused;
    this.camera.setPaused(paused);
    if (paused) this.halt();
  }

  constructor(map: MlMap, start: [number, number], onMove?: (s: BikeState, at?: number) => void, district?: District, landmark?: [number,number]) {
    this.landmark = landmark;
    this.road = new RoadNetwork(district);
    this.obstacles = new Obstacles(this.road, district);
    this.map = map;
    this.camera = new ChaseCamera(map);
    this.onMove = onMove;
    this.contacts.onImpact = (speed) => this.engine.crash(speed);
    this.state = { lng: start[0], lat: start[1], horn: false, flash: false, highBeam: false, ...stopped() };
  }

  receiveBump(bump: Bump) {
    if (!this.paused) this.contacts.receive(this.state, bump);
  }

  setSoundEnabled(on: boolean) {
    this.engine.setEnabled(on);
  }

  setTouch(key: ' ' | 's' | 'w', down: boolean) {
    if (down) this.touches.add(key);
    else this.touches.delete(key);
    // Phones allow sound when the finger lifts, not when it lands.
    this.engine.ensureStarted();
  }

  setTouchSteer(amount: number) {
    this.touchSteer = amount;
  }

  releaseTouch = () => {
    this.touches.clear();
    this.touchSteer = 0;
  };

  setHorn(source: string, down: boolean) {
    if (this.paused && down) return;
    if (down) this.hornInputs.add(source);
    else this.hornInputs.delete(source);
    const held = this.hornInputs.size > 0;
    if (this.state.horn === held) return;
    this.state.horn = held;
    this.engine.setHorn(held);
    this.map.triggerRepaint();
  }

  setFlash(source: string, down: boolean) {
    if (this.paused) return;
    const now = performance.now();
    this.headlights.set(source, down, now);
    this.updateFlash(now);
  }

  private updateFlash(now: number) {
    const { flash, highBeam } = this.headlights.sample(now);
    if (flash === this.state.flash && highBeam === this.state.highBeam) return;
    this.state.flash = flash;
    this.state.highBeam = highBeam;
    this.map.triggerRepaint();
  }

  nearbyHorn(level: number) {
    this.engine.setNearbyHorn(this.paused || document.hidden ? 0 : level);
  }

  private onVisibility = () => {
    if (!document.hidden) return;
    this.releaseTouch();
    this.halt();
  };

  start() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseTouch);
    window.addEventListener('blur', this.halt);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.last = performance.now();
    this.loop(this.last);
  }

  stop() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.releaseTouch);
    window.removeEventListener('blur', this.halt);
    document.removeEventListener('visibilitychange', this.onVisibility);
    cancelAnimationFrame(this.raf);
    this.keys.clear();
    this.camera.dispose();
    this.engine.stop();
  }

  private halt = () => {
    this.keys.clear();
    this.hornInputs.clear();
    this.headlights.reset();
    this.state.flash = this.state.highBeam = false;
    this.state.horn = false;
    this.engine.setHorn(false);
    this.engine.setNearbyHorn(0);
    this.elapsed = 0;
    this.contacts.reset();
    Object.assign(this.state, stopped(this.state.heading));
    this.map.triggerRepaint();
    this.engine.update(0, false);
    this.onMove?.(this.state);
  };

  // The grid is already on the road. A fresh road snap would merge lanes.
  acceptGrid() {
    this.contacts.reset();
    this.snapped = true;
    this.cameraHeading = this.state.heading;
    this.camera.reset();
    this.onMove?.(this.state);
  }

  private alignToRoad() {
    const s = this.state;
    const snap = this.road.snap(s.lng, s.lat);
    if (!snap) return;
    // Keep the closer of the two road directions on manual recovery.
    if (this.snapped && Math.cos(s.heading - snap.heading) < 0) snap.heading += Math.PI;
    Object.assign(s, snap);
    this.cameraHeading = s.heading;
    this.snapped = true;
    this.camera.reset();
    if (this.landmark) {
      const [lng,lat] = this.landmark;
      this.camera.lookTowards(Math.atan2((lng-s.lng)*mPerDegLng(s.lat),(lat-s.lat)*M_PER_DEG_LAT)-s.heading);
      this.landmark = undefined;
    }
  }

  /** Put the car back on the nearest road. */
  recover() {
    if (this.paused || !this.snapped) return;
    this.halt();
    this.alignToRoad();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.paused || e.ctrlKey || e.metaKey || e.altKey ||
      e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.key.toLowerCase();
    if (k === 'f' || k === 'l') {
      e.preventDefault();
      if (!e.repeat) this.setFlash(k, true);
      return;
    }
    if (k === 'h') {
      e.preventDefault();
      if (!e.repeat) this.setHorn('keyboard', true);
      return;
    }
    if (!DRIVE_KEYS.has(k)) return;
    e.preventDefault();
    if (k === 'v') return this.camera.reset();
    if (k === 'r') {
      if (!e.repeat) this.recover();
      return;
    }
    this.keys.add(k);
    if (this.has('w', 'arrowup', 's', 'arrowdown')) this.engine.ensureStarted();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (['f','l'].includes(e.key.toLowerCase())) this.setFlash(e.key.toLowerCase(), false);
    if (e.key.toLowerCase() === 'h') this.setHorn('keyboard', false);
    this.keys.delete(e.key.toLowerCase());
  };

  private has(...ks: string[]) {
    return ks.some((k) => this.keys.has(k) || this.touches.has(k));
  }

  private loop = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.paused) {
      if (this.state.flash) this.updateFlash(now);
      this.step(dt);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private step(dt: number) {
    const s = this.state;
    // A neighbouring tile can arrive before the selected street's tile.
    if (!this.snapped && !(this.road.local && cityCells.covers(s.lng,s.lat)) && !this.map.isSourceLoaded('openmaptiles')) return;
    this.road.maybeRefresh(this.map, s.lng, s.lat);
    if (!this.snapped) this.alignToRoad();
    this.obstacles.maybeRefresh(this.map, s.lng, s.lat);

    const input = {
      throttle: this.has('w', 'arrowup'),
      brake: this.has('s', 'arrowdown'),
      steer: Number(this.has('d', 'arrowright')) - Number(this.has('a', 'arrowleft')) || this.touchSteer,
      handbrake: this.has(' '),
    };
    const mLng = mPerDegLng(s.lat);
    const { braking, wheelAngle } = s;
    this.elapsed += dt;
    this.contacts.begin(s, performance.now());
    while (this.elapsed >= STEP) {
      this.elapsed -= STEP;
      drive(s, input, STEP);
      const { x, y } = this.contacts.step(s, STEP);
      const { lng, lat } = s;
      // Pavements, squares and parks are open. Only solid objects stop the car.
      const wall = x || y || this.contacts.sliding ? this.obstacles.advance(s, x / mLng, y / M_PER_DEG_LAT) : null;
      if (wall) {
        hitWall(s, wall.nx, wall.ny, STEP);
        this.contacts.hitWall(wall.nx, wall.ny);
      }
      this.contacts.moved((s.lng - lng) * mLng, (s.lat - lat) * M_PER_DEG_LAT, STEP);
    }

    if (braking !== s.braking || Math.abs(wheelAngle - s.wheelAngle) > 0.0001) this.map.triggerRepaint();
    this.engine.update(Math.abs(s.speed) / topSpeed(s), input.throttle, driftAngle(s) / 45);
    // Follow the path through a drift so the player sees the rear swing out.
    const delta = s.heading - 0.8 * s.slip - this.cameraHeading;
    this.cameraHeading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-9 * dt));
    s.street = this.road.streetAt(s.lng,s.lat,s.heading);
    this.camera.follow(s.lng, s.lat, this.cameraHeading, s.speed, this.keys, dt);
    // The physics runs in whole steps, so the pose is a little older than the frame.
    this.onMove?.(s, this.last - this.elapsed * 1000);
  }
}
