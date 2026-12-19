import type { Map as MlMap } from 'maplibre-gl';
import { RIDE_PITCH, RIDE_ZOOM } from './style.ts';

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

/** Orbit is relative to the chase heading. Looking around never steers the car. */
export class ChaseCamera {
  private map: MlMap;
  private canvas: HTMLCanvasElement;
  private pointers = new Map<number, PointerEvent>();
  private orbit = 0;
  private tilt = 0;
  private zoom = 0;
  private yaw = 0;
  private pitch = RIDE_PITCH;
  private suspended = false;

  constructor(map: MlMap) {
    this.map = map;
    this.canvas = map.getCanvas();
    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('lostpointercapture', this.release);
    this.canvas.addEventListener('wheel', this.wheel, { passive: false });
    this.canvas.addEventListener('dblclick', this.reset);
  }

  dispose() {
    this.releaseAll();
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.move);
    this.canvas.removeEventListener('lostpointercapture', this.release);
    this.canvas.removeEventListener('wheel', this.wheel);
    this.canvas.removeEventListener('dblclick', this.reset);
  }

  setPaused(paused: boolean) {
    this.suspended = paused;
    if (paused) this.releaseAll();
  }

  // Frame a landmark while parked. Driving restores the chase angle.
  lookTowards(angle: number) {
    this.orbit = this.yaw = wrap(angle);
    this.tilt = 84 - RIDE_PITCH;
    this.pitch = 84;
  }

  reset = () => {
    this.orbit = this.tilt = this.zoom = 0;
  };

  private down = (event: PointerEvent) => {
    if (this.suspended || event.button !== 0 || this.pointers.size >= 2) return;
    this.pointers.set(event.pointerId, event);
    this.canvas.setPointerCapture(event.pointerId);
  };

  private move = (event: PointerEvent) => {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;
    this.pointers.set(event.pointerId, event);
    if (this.pointers.size === 2) {
      const other = [...this.pointers.values()].find(p => p !== event)!;
      const gap = (p: PointerEvent) => Math.max(8, Math.hypot(other.clientX - p.clientX, other.clientY - p.clientY));
      this.zoom = clamp(this.zoom + Math.log2(gap(event) / gap(previous)), -1.6, 0.85);
      return;
    }
    this.orbit = wrap(this.orbit - (event.clientX - previous.clientX) * 2 * Math.PI / Math.min(980, this.canvas.clientWidth));
    this.tilt = clamp(this.tilt + (event.clientY - previous.clientY) * 0.15, 32 - RIDE_PITCH, 84 - RIDE_PITCH);
  };

  private release = (event: PointerEvent) => {
    this.pointers.delete(event.pointerId);
  };

  private releaseAll() {
    for (const id of this.pointers.keys()) {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    }
    this.pointers.clear();
  }

  private wheel = (event: WheelEvent) => {
    if (this.suspended || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    this.zoom = clamp(this.zoom - delta * 0.0025, -1.6, 0.85);
  };

  follow(lng: number, lat: number, heading: number, speed: number, keys: Set<string>, dt: number) {
    const dragging = this.pointers.size > 0;
    if (!dragging && Math.abs(speed) > 0.5) this.orbit = this.tilt = 0;
    const glance = keys.has('c') ? Math.PI : (Number(keys.has('e')) - Number(keys.has('q'))) * Math.PI / 2;
    const target = glance || this.orbit;
    const response = 1 - Math.exp(-(dragging ? 30 : 10) * dt);
    this.yaw = wrap(this.yaw + wrap(target - this.yaw) * response);
    this.pitch += (RIDE_PITCH + this.tilt - this.pitch) * response;

    // Keep the car in the lower third at all zoom levels. Allow room for
    // its full length in profile, including on portrait screens.
    const bearing = heading + this.yaw;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const framing = Math.min(height / 800, width / 520);
    const relativeAngle = heading + this.yaw - this.map.getBearing() * Math.PI / 180;
    const span = 260 + 260 * Math.abs(Math.sin(this.yaw));
    const maxZoom = Math.min(this.map.getMaxZoom(), RIDE_ZOOM + Math.log2(width / span));
    const zoom = clamp(RIDE_ZOOM + Math.log2(framing) + this.zoom, 18, maxZoom);
    const rad = this.pitch * Math.PI / 180;
    const mLng = 111320 * Math.cos(lat * Math.PI / 180);
    const pixelsPerMetre = 512 * 2 ** zoom / (360 * mLng);
    // Reserve space below the rear bumper for the HUD at close range.
    const base = clamp(0.16 + (height - 800) / 1700, 0.04, 0.16);
    const close = Math.max(0, zoom - RIDE_ZOOM - Math.log2(framing));
    const offset = Math.max(-0.04, base - 0.115*close - 0.003*(RIDE_PITCH - this.pitch));
    const ahead = height * offset / (pixelsPerMetre * (Math.cos(rad) + offset / 1.5 * Math.sin(rad)));
    const center: [number, number] = [lng + ahead * Math.sin(bearing) / mLng, lat + ahead * Math.cos(bearing) / 111320];
    const current = this.map.getCenter();
    if (Math.abs(current.lng-center[0]) < 1e-10 && Math.abs(current.lat-center[1]) < 1e-10 &&
      Math.abs(wrap(relativeAngle)) < 1e-5 && Math.abs(this.pitch-this.map.getPitch()) < 1e-4 &&
      Math.abs(zoom-this.map.getZoom()) < 1e-5) return;
    this.map.jumpTo({
      center,
      bearing: bearing * 180 / Math.PI, pitch: this.pitch, zoom,
    });
  }
}
