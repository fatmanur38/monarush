import type { PlayerState } from './multiplayer';

/** `at` is when the sender drew the pose, on the sender's clock. */
type Sample = { at: number; pose: PlayerState };
const interval = 100; // RoomClient sends one pose per 100 ms.
export const delay = 120;
const M = 111320;
/** A silent car keeps its speed for HOLD ms, then rolls out over about COAST. */
const HOLD = 100;
const COAST = 250;
/** The fastest packet marks the clock offset. Let it age, in ms per second,
 * so a lasting change of route or clock drift is followed. */
const DRIFT = 20;

export class RemoteMotion {
  private samples: Sample[] = [];
  /** Local minus sender time for the quickest recent packet. */
  private offset = Infinity;
  private stamped = false;
  private seen?: PlayerState;
  private lastArrival = -Infinity;
  private since = Infinity;

  /** How long (ms) the newest pose has been overdue, beyond the buffer. */
  private waiting(now: number) {
    const last = this.samples.at(-1);
    return last ? now - this.offset - delay - last.at : 0;
  }

  /** Whether the present position can be predicted well enough for contact. */
  reliable(now: number) {
    return this.waiting(now) < 110 && now - this.since > 450;
  }

  /** Measured velocity (m/s, east and north) and turn rate of the pose read at
   * `now`, and how many seconds that pose has been waiting for the next packet.
   * A silent car slows to rest where it is; it is never drawn back. */
  travel(now: number) {
    const [a, b] = this.samples;
    if (!b) return { vx: 0, vy: 0, turn: 0, late: 0 };
    const seconds = (b.at - a.at) / 1000;
    const turn = b.pose.heading - a.pose.heading;
    const wait = Math.max(0, this.waiting(now));
    return {
      vx: (b.pose.lng - a.pose.lng) * Math.cos(b.pose.lat * Math.PI / 180) * M / seconds,
      vy: (b.pose.lat - a.pose.lat) * M / seconds,
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)) / seconds,
      late: (Math.min(wait, HOLD) + COAST * (1 - Math.exp(-Math.max(0, wait - HOLD) / COAST))) / 1000,
    };
  }

  private add(pose: PlayerState, now: number) {
    const q = this.samples;
    const stamped = pose.t !== undefined;
    // A pose from the server itself carries no time. Never mix the two clocks.
    const last = stamped === this.stamped ? q.at(-1) : undefined;
    this.stamped = stamped;
    const gap = now - this.lastArrival;
    this.lastArrival = now;
    let at = pose.t;
    if (at === undefined) {
      // A page from before timestamps: guess from the arrival time.
      const expected = last ? last.at + interval : now;
      at = Math.abs(now - expected) < 80 ? expected + (now - expected) * 0.15 : now;
      if (last) at = Math.max(last.at + 1, at);
    }
    // The same moment again, for example with another vehicle or paused.
    if (last && at <= last.at && last.at - at < 1000) {
      if (at === last.at) last.pose = pose;
      return;
    }
    const step = last ? Math.hypot(
      (pose.lng - last.pose.lng) * Math.cos(pose.lat * Math.PI / 180),
      pose.lat - last.pose.lat,
    ) * M : 0;
    const passed = last ? at - last.at : 0;
    const restart = !last || passed < 0 || passed > (stamped ? 1000 : 400) || step > Math.max(45, passed * 0.2);
    if (restart || gap > 400) this.since = now;
    if (restart) {
      this.samples = [{ at, pose }];
      this.offset = now - at;
      return;
    }
    if (stamped) this.offset = Math.min(this.offset + DRIFT * gap / 1000, now - at);
    q.push({ at, pose });
    if (q.length > 8) q.shift();
  }

  // Each decoded state has a fresh identity. The sender's timestamps give its
  // true speed however unevenly the packets arrive.
  read(pose: PlayerState, now: number): PlayerState {
    if (this.seen !== pose) {
      this.seen = pose;
      this.add(pose, now);
    }
    const q = this.samples;
    const time = now - this.offset - delay;
    while (q.length > 2 && q[1].at <= time) q.shift();
    const [a, b] = q;
    if (!b || time <= a.at) return a.pose;
    const t = Math.min(1, (time - a.at) / (b.at - a.at));
    const from = a.pose, to = b.pose;
    const turn = to.heading - from.heading;
    const mix = (x: number, y: number) => x + (y - x) * t;
    return {
      ...to,
      lng: mix(from.lng, to.lng),
      lat: mix(from.lat, to.lat),
      heading: from.heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * t,
      speed: time - b.at > 400 ? 0 : mix(from.speed, to.speed),
      wheelAngle: mix(from.wheelAngle, to.wheelAngle),
    };
  }
}
