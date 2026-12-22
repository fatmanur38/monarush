import type { PlayerState } from './multiplayer';

type Sample = { at: number; pose: PlayerState };
const interval = 100; // RoomClient sends one pose per 100 ms.
export const delay = 120;

export class RemoteMotion {
  private samples: Sample[] = [];
  private lastArrival = -Infinity;
  private since = Infinity;

  /** Whether the present position can be predicted well enough for contact.
   * After a gap the car is drawn where it was, not where it is. */
  reliable(now: number) {
    return now - this.lastArrival < 230 && now - this.since > 450;
  }

  /** Measured velocity (m/s, east and north) and turn rate of the pose read at
   * `now`, and how many seconds that pose has been waiting for the next packet. */
  travel(now: number) {
    const [a, b] = this.samples;
    if (!b || now - delay - b.at > 240) return { vx: 0, vy: 0, turn: 0, late: 0 };
    const seconds = (b.at - a.at) / 1000;
    const turn = b.pose.heading - a.pose.heading;
    return {
      vx: (b.pose.lng - a.pose.lng) * Math.cos(b.pose.lat * Math.PI / 180) * 111320 / seconds,
      vy: (b.pose.lat - a.pose.lat) * 111320 / seconds,
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)) / seconds,
      late: Math.max(0, now - delay - b.at) / 1000,
    };
  }

  // Each decoded state has a fresh identity. Keep rendering on the local
  // monotonic clock without changing the poses used by the race server.
  read(pose: PlayerState, now: number): PlayerState {
    const q = this.samples;
    const last = q.at(-1);
    if (last?.pose !== pose) {
      const gap = now - this.lastArrival;
      this.lastArrival = now;
      const jump = last && Math.hypot(
        (pose.lng - last.pose.lng) * Math.cos(pose.lat * Math.PI / 180),
        pose.lat - last.pose.lat,
      ) * 111320 > 45;
      if (gap > 230 || !last || jump) this.since = now;
      if (!last || jump || gap > 400) {
        this.samples = [{ at: now, pose }];
        return pose;
      }
      // Absorb small arrival jitter, but resync after a missed update.
      const expected = last.at + interval;
      const at = Math.abs(now - expected) < 80
        ? expected + (now - expected) * 0.15 : now;
      q.push({ at: Math.max(last.at + 1, at), pose });
      if (q.length > 6) q.shift();
    }
    const time = now - delay;
    while (q.length > 2 && q[1].at <= time) q.shift();
    const [a, b] = q;
    if (!b || time <= a.at) return a.pose;
    const span = b.at - a.at;
    // Never predict through a stop, a corner or the finish line.
    const late = time - b.at;
    const t = Math.min(1, (time - a.at) / span);
    const from = a.pose, to = b.pose;
    const turn = to.heading - from.heading;
    const mix = (x: number, y: number) => x + (y - x) * t;
    return {
      ...to,
      lng: from.lng + (to.lng - from.lng) * t,
      lat: from.lat + (to.lat - from.lat) * t,
      heading: from.heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * t,
      speed: late > 240 ? 0 : mix(from.speed, to.speed),
      wheelAngle: mix(from.wheelAngle, to.wheelAngle),
    };
  }
}
