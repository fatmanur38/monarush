import test from 'node:test';
import assert from 'node:assert/strict';
import { delay, RemoteMotion } from '../src/lib/remoteMotion.ts';
import { CarContacts } from '../src/lib/carContact.ts';

const pose = (m, heading = 0) => ({
  lng: 0, lat: m / 111320, heading, speed: 20, wheelAngle: 0, braking: false,
});

test('10 Hz poses produce continuous travel under uneven packet timing', () => {
  const motion = new RemoteMotion();
  let state = pose(0), previous = 0;
  for (let t = 0; t <= 1000; t += 10) {
    if (t && t % 200 === 0) state = pose(t / 50);
    if (t % 200 === 110) state = pose((t - 10) / 50);
    const m = motion.read(state, t).lat * 111320;
    if (t > 120) assert.ok(m - previous > 0.18 && m - previous < 0.22);
    previous = m;
  }
});
test('shortest turn across north, no prediction beyond last packet', () => {
  const motion = new RemoteMotion();
  motion.read(pose(0, -0.1), 0);
  const next = pose(2, 2*Math.PI - 0.1 + 0.2);
  motion.read(next, 100);
  assert.ok(Math.abs(motion.read(next, 170).heading) < 1e-6);
  const frozen = motion.read(next, 700);
  assert.equal(frozen.lat, next.lat);
  assert.equal(frozen.speed, 0);
  assert.equal(next.speed, 20);
});
test('teleport and reconnect drop old samples', () => {
  const motion = new RemoteMotion();
  motion.read(pose(0), 0);
  assert.equal(motion.read(pose(200), 100).lat, pose(200).lat);
  assert.equal(motion.read(pose(202), 800).lat, pose(202).lat);
});

/** Watch a car through a network with the given delay for each 10 Hz pose. */
function watch(position, delays, seconds) {
  const motion = new RemoteMotion(), contacts = new CarContacts();
  const wire = [], drawn = [];
  let seen = pose(position(0)), arrival = 0;
  for (let f = 0; f < seconds * 60; f++) {
    const now = f * 1000 / 60;
    if (f % 6 === 0) {
      arrival = Math.max(arrival, now + delays(f / 6));
      wire.push([arrival, { ...pose(position(now / 1000)), t: now }]);
    }
    while (wire[0]?.[0] <= now) seen = wire.shift()[1];
    const past = motion.read(seen, now);
    const at = contacts.place('p', past, motion.travel(now), (delay + 200) / 1000, motion.reliable(now), now);
    drawn.push({ now, m: at.lat * 111320, solid: motion.reliable(now) });
  }
  return drawn;
}

test('uneven delivery does not shake a car that drives steadily', () => {
  const uneven = [0, 60, 15, 110, 5, 0, 80, 30];
  const drawn = watch((t) => 40 * t, (i) => 200 + uneven[i % 8], 8);
  for (let i = 121; i < drawn.length; i++) {
    const speed = (drawn[i].m - drawn[i - 1].m) * 60;
    assert.ok(Math.abs(speed - 40) < 2.5, `${speed} m/s at ${drawn[i].now}`);
    assert.ok(Math.abs(drawn[i].m - 40 * drawn[i].now / 1000) < 1.5);
    assert.ok(drawn[i].solid);
  }
});

test('a car whose packets stop is never drawn driving backwards', () => {
  const drawn = watch((t) => 40 * t, (i) => (i >= 30 && i < 38 ? 200 + (38 - i) * 100 : 200), 7);
  for (let i = 121; i < drawn.length; i++) assert.ok(drawn[i].m >= drawn[i - 1].m - 1e-6, String(drawn[i].now));
  assert.ok(Math.abs(drawn.at(-1).m - 40 * drawn.at(-1).now / 1000) < 0.5);
});

test('poses with and without a timestamp are never put on one clock', () => {
  const motion = new RemoteMotion();
  motion.read(pose(0), 5000);
  const first = { ...pose(3), t: 4900 };
  assert.equal(motion.read(first, 5100).lat, first.lat);
});
