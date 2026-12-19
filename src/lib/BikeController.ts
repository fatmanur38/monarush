import { inCentre, type District } from './district';
import type { Map as MlMap } from 'maplibre-gl';
import { ChaseCamera } from './chaseCamera';
import { RoadNetwork } from './roads';
import { EngineSound } from './engineSound';
import { drive, driftAngle, MAX_SPEED, slideAlongEdge, stopped, type Motion } from './drivePhysics';

export interface BikeState extends Motion {
  lng: number;
  lat: number;
  street?: string;
}

const M_PER_DEG_LAT = 111_320;
const mPerDegLng = (lat: number) => M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
const STEP = 1 / 120;
const DRIVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'r', 'q', 'e', 'c', 'v']);

export class BikeController {
  state: BikeState;
  private keys = new Set<string>();
  private raf = 0;
  private last = 0;
  private elapsed = 0;
  private camera: ChaseCamera;
  private cameraHeading = 0;
  private map: MlMap;
  private onMove?: (s: BikeState) => void;
  private road: RoadNetwork;
  private engine = new EngineSound();
  private snapped = false;
  private landmark?: [number,number];
  private paused = false;

  setPaused(paused: boolean) {
    this.paused = paused;
    this.camera.setPaused(paused);
    if (paused) this.halt();
  }

  constructor(map: MlMap, start: [number, number], onMove?: (s: BikeState) => void, district?: District, landmark?: [number,number]) {
    this.landmark = landmark;
    this.road = new RoadNetwork(district);
    this.map = map;
    this.camera = new ChaseCamera(map);
    this.onMove = onMove;
    this.state = { lng: start[0], lat: start[1], ...stopped() };
  }

  setSoundEnabled(on: boolean) {
    this.engine.setEnabled(on);
  }

  start() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.halt);
    this.last = performance.now();
    this.loop(this.last);
  }

  stop() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.halt);
    cancelAnimationFrame(this.raf);
    this.keys.clear();
    this.camera.dispose();
    this.engine.stop();
  }

  private halt = () => {
    this.keys.clear();
    this.elapsed = 0;
    Object.assign(this.state, stopped(this.state.heading));
    this.map.triggerRepaint();
    this.engine.update(0, false);
    this.onMove?.(this.state);
  };

  // The grid is already on the road. A fresh road snap would merge lanes.
  acceptGrid() {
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

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.paused || e.ctrlKey || e.metaKey || e.altKey ||
      e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.key.toLowerCase();
    if (!DRIVE_KEYS.has(k)) return;
    e.preventDefault();
    if (k === 'v') return this.camera.reset();
    if (k === 'r') {
      if (!e.repeat && this.snapped) {
        this.halt();
        this.alignToRoad();
      }
      return;
    }
    this.keys.add(k);
    if (this.has('w', 'arrowup', 's', 'arrowdown')) this.engine.ensureStarted();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private has(...ks: string[]) {
    return ks.some((k) => this.keys.has(k));
  }

  private loop = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.paused) this.step(dt);
    this.raf = requestAnimationFrame(this.loop);
  };

  private step(dt: number) {
    const s = this.state;
    // A neighbouring tile can arrive before the selected street's tile.
    if (!this.snapped && !(this.road.local && inCentre(s.lng,s.lat)) && !this.map.isSourceLoaded('openmaptiles')) return;
    this.road.maybeRefresh(this.map, s.lng, s.lat);
    if (!this.snapped) this.alignToRoad();

    const input = {
      throttle: this.has('w', 'arrowup'),
      brake: this.has('s', 'arrowdown'),
      steer: Number(this.has('d', 'arrowright')) - Number(this.has('a', 'arrowleft')),
      handbrake: this.has(' '),
    };
    const mLng = mPerDegLng(s.lat);
    const { braking, wheelAngle } = s;
    this.elapsed += dt;
    while (this.elapsed >= STEP) {
      this.elapsed -= STEP;
      drive(s, input, STEP);
      if (!s.speed) continue;
      const course = s.heading - s.slip;
      s.lat += s.speed * STEP * Math.cos(course) / M_PER_DEG_LAT;
      s.lng += s.speed * STEP * Math.sin(course) / mLng;
      const edge = this.road.edge(s.lng, s.lat);
      if (edge) {
        s.lat = edge.lat;
        s.lng = edge.lng;
        slideAlongEdge(s, edge.nx, edge.ny, STEP);
      }
    }

    if (braking !== s.braking || Math.abs(wheelAngle - s.wheelAngle) > 0.0001) this.map.triggerRepaint();
    this.engine.update(Math.abs(s.speed) / MAX_SPEED, input.throttle, driftAngle(s) / 45);
    // Follow the path through a drift so the player sees the rear swing out.
    const delta = s.heading - 0.8 * s.slip - this.cameraHeading;
    this.cameraHeading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-9 * dt));
    s.street = this.road.streetAt(s.lng,s.lat,s.heading);
    this.camera.follow(s.lng, s.lat, this.cameraHeading, s.speed, this.keys, dt);
    this.onMove?.(s);
  }
}
