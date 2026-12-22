import { topSpeed, type Motion } from './drivePhysics.ts';

/** Contact between players' cars. Each browser simulates only its own car, so
 * the one that notices a hit first tells the other how hard it was struck.
 * All vectors are metres or m/s, east then north. Turns are clockwise. */
const M_PER_DEG_LAT = 111_320;
const LENGTH = 2.15; // half extents of the body
const WIDTH = 0.88;
const K2 = (LENGTH ** 2 + WIDTH ** 2) / 3; // yaw inertia of a box, per unit mass
const BOUNCE = 0.28;
const FRICTION = 0.3;
const MAX_SPIN = 3.5;
const MAX_REVERSE = 7; // drivePhysics does not roll backwards any faster
const SEND_GAP = 0.16;
const EASE = 9; // 1/s, how fast a drawn car closes in on its predicted place
const SNAP = 30; // m, beyond this it was moved, not mispredicted
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

export interface Bump {
  /** Change of velocity for the car that was hit. */
  dx: number;
  dy: number;
  /** Its resulting speed along that change. Makes the message idempotent. */
  v: number;
  spin: number;
}
export interface RemotePose {
  lng: number;
  lat: number;
  heading: number;
  /** The driver is in a menu, so nothing can move the car. */
  held?: boolean;
}
/** Measured motion of a remote car. */
export interface Travel {
  vx: number;
  vy: number;
  turn: number;
  /** Seconds the pose has stood still for want of a packet. */
  late: number;
}
interface Peer extends RemotePose, Travel {
  at: number;
  solid: boolean;
  /** Paused or against a wall: pushes so far moved it nowhere. */
  stuck: boolean;
  /** Unanswered push (m/s) and how long it has gone unanswered. */
  owed: number;
  owedFor: number;
  /** Where it is drawn, before any expected reaction to a push. */
  drawn: RemotePose;
  /** Its expected reaction, shown until its own packets confirm it. */
  push: { vx: number; vy: number; spin: number; x: number; y: number; turn: number; age: number };
}
interface Body {
  id: string;
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
  spin: number;
  peer: Peer;
}

/** Overlap of two car-sized boxes, the first at the origin. The normal points
 * at the second car and the contact point is relative to the first. */
export function touch(heading: number, x: number, y: number, other: number) {
  if (Math.hypot(x, y) > 2 * Math.hypot(LENGTH, WIDTH)) return null;
  const axes = [heading, heading + Math.PI / 2, other, other + Math.PI / 2].map((h) => [Math.sin(h), Math.cos(h)]);
  const reach = ([ux, uy]: number[], [ax, ay]: number[], [bx, by]: number[]) =>
    LENGTH * Math.abs(ux * ax + uy * ay) + WIDTH * Math.abs(ux * bx + uy * by);
  let depth = Infinity,
    nx = 0,
    ny = 0;
  for (const axis of axes) {
    const gap = axis[0] * x + axis[1] * y;
    const overlap = reach(axis, axes[0], axes[1]) + reach(axis, axes[2], axes[3]) - Math.abs(gap);
    if (overlap <= 0) return null;
    if (overlap < depth - 1e-6) {
      depth = overlap;
      const side = gap < 0 ? -1 : 1;
      nx = axis[0] * side;
      ny = axis[1] * side;
    }
  }
  // Average the corners of each car that lie inside the other.
  let px = 0,
    py = 0,
    n = 0;
  for (const [cx, cy, a, b, ox, oy] of [
    [0, 0, axes[0], axes[1], x, y],
    [x, y, axes[2], axes[3], 0, 0],
  ] as [number, number, number[], number[], number, number][]) {
    const [c, d] = a === axes[0] ? [axes[2], axes[3]] : [axes[0], axes[1]];
    for (const l of [-LENGTH, LENGTH])
      for (const w of [-WIDTH, WIDTH]) {
        const qx = cx + a[0] * l + b[0] * w,
          qy = cy + a[1] * l + b[1] * w;
        const u = (qx - ox) * c[0] + (qy - oy) * c[1],
          v = (qx - ox) * d[0] + (qy - oy) * d[1];
        if (Math.abs(u) > LENGTH + 0.01 || Math.abs(v) > WIDTH + 0.01) continue;
        px += qx;
        py += qy;
        n++;
      }
  }
  return { nx, ny, depth, px: n ? px / n : x / 2, py: n ? py / n : y / 2 };
}

export class CarContacts {
  send?: (id: string, bump: Bump) => void;
  onImpact?: (speed: number) => void;
  /** Sideways slide and spin that the tyres have not absorbed yet. */
  private slide = { x: 0, y: 0, spin: 0 };
  private peers = new Map<string, Peer>();
  private bodies: Body[] = [];
  private pending = new Map<string, Bump>();
  private wait = 0;

  reset() {
    this.slide = { x: 0, y: 0, spin: 0 };
    this.pending.clear();
  }

  remove(id: string) {
    this.peers.delete(id);
    this.pending.delete(id);
  }

  /** Bring a delayed remote pose up to the present and remember it for contact.
   * `lag` is its age in seconds. Returns the pose to draw. */
  place(id: string, pose: RemotePose, travel: Travel, lag: number, solid: boolean, now: number): RemotePose {
    let p = this.peers.get(id);
    if (!p) {
      p = {
        ...pose,
        ...travel,
        at: now,
        solid,
        stuck: false,
        owed: 0,
        owedFor: 0,
        drawn: { lng: NaN, lat: NaN, heading: NaN },
        push: { vx: 0, vy: 0, spin: 0, x: 0, y: 0, turn: 0, age: 1 },
      };
      this.peers.set(id, p);
    }
    const dt = Math.max(0, Math.min(0.1, (now - p.at) / 1000));
    const { drawn, push } = p;
    const mLng = M_PER_DEG_LAT * Math.cos((pose.lat * Math.PI) / 180);
    // Overdue cars slow down; the first overdue frame still ends a normal one.
    const roll = travel.late && p.late ? Math.max(0, travel.late - p.late) : dt;
    lag += travel.late;
    const half = (travel.turn * lag) / 2,
      c = Math.cos(half),
      s = Math.sin(half);
    const lng = pose.lng + ((travel.vx * c + travel.vy * s) * lag) / mLng,
      lat = pose.lat + ((travel.vy * c - travel.vx * s) * lag) / M_PER_DEG_LAT,
      heading = pose.heading + travel.turn * lag;
    // Roll on at the measured speed and ease out the error of the prediction,
    // so a correction bends the path instead of moving the car back and forth.
    const c2 = Math.cos(2 * half),
      s2 = Math.sin(2 * half);
    drawn.lng += ((travel.vx * c2 + travel.vy * s2) * roll) / mLng;
    drawn.lat += ((travel.vy * c2 - travel.vx * s2) * roll) / M_PER_DEG_LAT;
    drawn.heading += travel.turn * roll;
    const error = Math.hypot((lng - drawn.lng) * mLng, (lat - drawn.lat) * M_PER_DEG_LAT);
    if (!(error < SNAP)) Object.assign(drawn, { lng, lat, heading });
    const ease = 1 - Math.exp(-EASE * dt);
    drawn.lng += (lng - drawn.lng) * ease;
    drawn.lat += (lat - drawn.lat) * ease;
    const off = heading - drawn.heading;
    drawn.heading += Math.atan2(Math.sin(off), Math.cos(off)) * ease;
    push.age += dt;
    if (pose.held) {
      p.stuck = true;
    } else if (Math.hypot(travel.vx, travel.vy) > 0.3) {
      p.stuck = false;
      p.owed = p.owedFor = 0;
    } else if (p.owed > 0.5) {
      p.owedFor += dt;
      if (p.owedFor > 2 * lag + 0.2) p.stuck = true;
    } else if (!p.owed) p.stuck = false;
    if (p.stuck) Object.assign(push, { vx: 0, vy: 0, spin: 0 });
    push.x += push.vx * dt;
    push.y += push.vy * dt;
    push.turn += push.spin * dt;
    const confirmed = push.age > 2 * lag;
    const fade = Math.exp(-(confirmed ? 7 : 0.8) * dt),
      rest = Math.exp(-(confirmed ? 12 : 1.5) * dt);
    push.x *= fade;
    push.y *= fade;
    push.turn *= fade;
    push.vx *= rest;
    push.vy *= rest;
    push.spin *= rest;
    Object.assign(p, travel, {
      at: now,
      solid,
      lng: drawn.lng + push.x / mLng,
      lat: drawn.lat + push.y / M_PER_DEG_LAT,
      heading: drawn.heading + push.turn,
    });
    return p;
  }

  /** Start a frame: positions of nearby cars relative to the player. */
  begin(s: RemotePose, now: number) {
    this.bodies = [];
    const mLng = M_PER_DEG_LAT * Math.cos((s.lat * Math.PI) / 180);
    for (const [id, peer] of this.peers) {
      const age = (now - peer.at) / 1000;
      if (!peer.solid || age > 0.5) continue;
      const vx = peer.vx + peer.push.vx,
        vy = peer.vy + peer.push.vy;
      const x = (peer.lng - s.lng) * mLng + vx * age,
        y = (peer.lat - s.lat) * M_PER_DEG_LAT + vy * age;
      if (Math.hypot(x, y) > 80) continue;
      this.bodies.push({ id, x, y, heading: peer.heading, vx, vy, spin: peer.turn + peer.push.spin, peer });
    }
  }

  /** Advance the player's car by one physics step. Returns its displacement.
   * `moved` must then report where solid scenery let the car go. */
  step(s: Motion, dt: number) {
    const { slide } = this;
    s.heading += slide.spin * dt;
    // Tyres scrub off a sideways slide at about one g.
    const size = Math.hypot(slide.x, slide.y);
    const keep = size > 0 ? Math.max(0, size - 9 * dt) / size : 0;
    slide.x *= keep;
    slide.y *= keep;
    slide.spin *= Math.exp(-3.2 * dt);
    if (Math.abs(slide.spin) < 0.01) slide.spin = 0;

    let [vx, vy] = this.velocity(s);
    let x = vx * dt,
      y = vy * dt;
    for (const b of this.bodies) {
      const rx = (b.vx - vx) * dt,
        ry = (b.vy - vy) * dt;
      const travel = Math.hypot(rx, ry);
      if (Math.hypot(b.x, b.y) > 5 + travel) continue;
      const parts = Math.max(1, Math.ceil(travel / 0.4));
      for (let k = 1; k <= parts; k++) {
        const t = k / parts;
        const bx = b.x + rx * t,
          by = b.y + ry * t;
        const hit = touch(s.heading, bx, by, b.heading);
        if (!hit) continue;
        // Stop where the bodies met and ease out of what overlap remains.
        const back = Math.min(0.1, hit.depth * 0.25);
        x -= vx * dt * (1 - t) + hit.nx * back;
        y -= vy * dt * (1 - t) + hit.ny * back;
        this.collide(s, b, bx, by, hit, vx, vy);
        [vx, vy] = this.velocity(s);
        break;
      }
    }
    this.flush(dt);
    return { x, y };
  }

  /** Keep the other cars in place relative to the player's actual movement. */
  moved(x: number, y: number, dt: number) {
    for (const b of this.bodies) {
      b.x += b.vx * dt - x;
      b.y += b.vy * dt - y;
      b.heading += b.spin * dt;
    }
  }

  /** Scenery stops a slide. The normal points into it. */
  hitWall(nx: number, ny: number) {
    const { slide } = this;
    const into = slide.x * nx + slide.y * ny;
    if (into <= 0) return;
    slide.x -= 1.2 * into * nx;
    slide.y -= 1.2 * into * ny;
    slide.spin *= 0.9;
  }

  get sliding() {
    return this.slide.x !== 0 || this.slide.y !== 0 || this.slide.spin !== 0;
  }

  /** Another player's browser saw its car hit this one. Apply only what this
   * browser has not already worked out for the same contact. */
  receive(s: Motion, { dx, dy, v, spin }: Bump) {
    const size = Math.hypot(dx, dy);
    if (!(size > 0)) return;
    const [vx, vy] = this.velocity(s);
    const share = Math.min(1, (v - (vx * dx + vy * dy) / size) / size);
    if (share <= 0) return;
    this.kick(s, dx * share, dy * share, spin * share);
    if (share > 0.3) this.onImpact?.(size * share * 2);
  }

  private velocity(s: Motion) {
    const course = s.heading - s.slip;
    return [Math.sin(course) * s.speed + this.slide.x, Math.cos(course) * s.speed + this.slide.y];
  }

  /** The part along the wheels changes the car's speed, the rest makes it slide. */
  private kick(s: Motion, dx: number, dy: number, spin: number) {
    const course = s.heading - s.slip;
    const ux = Math.sin(course),
      uy = Math.cos(course);
    const speed = s.speed + dx * ux + dy * uy;
    const rolling = Math.max(-MAX_REVERSE, Math.min(topSpeed(s), speed));
    const along = rolling - s.speed + Math.max(0, speed - rolling); // no free top speed
    s.speed = rolling;
    this.slide.x += dx - along * ux;
    this.slide.y += dy - along * uy;
    this.slide.spin = clamp(this.slide.spin + spin, MAX_SPIN);
  }

  private collide(
    s: Motion,
    b: Body,
    bx: number,
    by: number,
    { nx, ny, px, py }: NonNullable<ReturnType<typeof touch>>,
    vx: number,
    vy: number,
  ) {
    const qx = px - bx,
      qy = py - by;
    // Clockwise turn w moves a point (x, y) by w * (y, -x).
    const ux = vx + this.slide.spin * py - b.vx - b.spin * qy,
      uy = vy - this.slide.spin * px - b.vy + b.spin * qx;
    const closing = ux * nx + uy * ny;
    if (closing <= 0) return;
    const arm = (x: number, y: number, dx: number, dy: number) => y * dx - x * dy;
    const { push, stuck } = b.peer;
    const give = (dx: number, dy: number) =>
      1 + arm(px, py, dx, dy) ** 2 / K2 + (stuck ? 0 : 1 + arm(qx, qy, dx, dy) ** 2 / K2);
    const j = ((1 + (closing > 1.5 ? BOUNCE : 0)) * closing) / give(nx, ny);
    const tx = -ny,
      ty = nx;
    const jt = clamp((ux * tx + uy * ty) / give(tx, ty), FRICTION * j);
    const dx = j * nx + jt * tx,
      dy = j * ny + jt * ty;
    const spin = clamp(arm(qx, qy, dx, dy) / K2, MAX_SPIN);
    this.kick(s, -dx, -dy, -arm(px, py, dx, dy) / K2);

    if (!stuck) {
      b.vx += dx;
      b.vy += dy;
      b.spin += spin;
      push.vx += dx;
      push.vy += dy;
      push.spin = clamp(push.spin + spin, MAX_SPIN);
      if (j > 0.3) push.age = 0;
    }
    b.peer.owed += Math.hypot(dx, dy);

    const sum = this.pending.get(b.id) ?? { dx: 0, dy: 0, v: 0, spin: 0 };
    sum.dx += dx;
    sum.dy += dy;
    sum.spin = clamp(sum.spin + spin, MAX_SPIN);
    const size = Math.hypot(sum.dx, sum.dy);
    sum.v = size > 0 ? (b.vx * sum.dx + b.vy * sum.dy) / size + (stuck ? size : 0) : 0;
    this.pending.set(b.id, sum);
    if (closing > 1.5) this.onImpact?.(closing);
  }

  private flush(dt: number) {
    this.wait = Math.max(0, this.wait - dt);
    if (this.wait) return;
    for (const [id, bump] of this.pending) {
      this.pending.delete(id);
      if (Math.hypot(bump.dx, bump.dy) < 0.1) continue;
      this.send?.(id, bump);
      this.wait = SEND_GAP;
      return;
    }
  }
}
