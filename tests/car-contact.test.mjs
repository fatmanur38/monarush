import assert from 'node:assert/strict';
import test from 'node:test';
import { CarContacts, touch } from '../src/lib/carContact.ts';
import { drive, stopped } from '../src/lib/drivePhysics.ts';
import { RemoteMotion, delay } from '../src/lib/remoteMotion.ts';

const M = 111320;
const STEP = 1 / 120;
const idle = { throttle: false, brake: false, steer: 0, handbrake: false };

/** Two browsers, 60 fps, 10 Hz poses and the given one-way delay between them. */
function duel(first, second, { oneWay = 60, seconds = 3, keys = [idle, idle], paused = -1, outage = [0, 0] } = {}) {
  const wire = [];
  const cars = [first, second].map(([x, y, heading, speed], i) => {
    const s = { ...stopped(heading), held: i === paused, lng: x / M, lat: y / M, speed };
    const car = { s, contacts: new CarContacts(), motion: new RemoteMotion(), seen: { ...s }, bumps: 0, log: [] };
    car.contacts.send = (_, bump) => {
      car.bumps++;
      wire.push({ at: now + oneWay, to: 1 - i, bump: { ...bump } });
    };
    return car;
  });
  [cars[0].seen, cars[1].seen] = [cars[1].seen, cars[0].seen];
  let now = 0,
    nearest = Infinity,
    deepest = 0;
  for (let frame = 0; frame < seconds * 60; frame++) {
    now = (frame * 1000) / 60;
    cars.forEach(({ s }, i) => {
      if (now >= outage[0] && now < outage[1]) return;
      if (frame % 6 === i * 3) wire.push({ at: now + oneWay, to: 1 - i, pose: { ...s } });
    });
    for (const m of wire.filter((m) => m.at <= now)) {
      wire.splice(wire.indexOf(m), 1);
      const car = cars[m.to];
      if (m.pose) car.seen = m.pose;
      else if (m.to !== paused) car.contacts.receive(car.s, m.bump);
    }
    cars.forEach((car, i) => {
      const { s, contacts, motion } = car;
      const past = motion.read(car.seen, now);
      contacts.place('peer', past, motion.travel(now), (delay + 2 * oneWay) / 1000, motion.reliable?.(now) ?? true, now);
      if (i === paused) return;
      contacts.begin(s, now);
      for (let k = 0; k < 2; k++) {
        drive(s, keys[i], STEP);
        const { x, y } = contacts.step(s, STEP);
        s.lng += x / M;
        s.lat += y / M;
        contacts.moved(x, y, STEP);
      }
      car.log.push(s.speed);
      assert.ok([s.lng, s.lat, s.speed, s.heading].every(Number.isFinite));
    });
    const [a, b] = cars.map((c) => c.s);
    const x = (b.lng - a.lng) * M,
      y = (b.lat - a.lat) * M;
    nearest = Math.min(nearest, Math.hypot(x, y));
    if (frame > 60) deepest = Math.max(deepest, touch(a.heading, x, y, b.heading)?.depth ?? 0);
  }
  const at = ({ s }) => ({ x: s.lng * M, y: s.lat * M });
  return { a: { ...cars[0], ...at(cars[0]) }, b: { ...cars[1], ...at(cars[1]) }, nearest, deepest };
}

test('box contact finds the facing sides and ignores a near miss', () => {
  const rear = touch(0, 0, 4, 0);
  assert.ok(rear.ny === 1 && Math.abs(rear.depth - 0.3) < 1e-9 && Math.abs(rear.py - 2) < 0.01);
  assert.equal(touch(0, 0, 4.4, 0), null);
  assert.equal(touch(0, 1.8, 0, 0), null);
  assert.equal(touch(0, -1.7, 0, 0).nx, -1);
  assert.ok(touch(0, 0, 2.9, Math.PI / 2));
});

test('a rear-end hit throws the parked car forward and slows the other', () => {
  const { a, b, deepest } = duel([0, 0, 0, 20], [0, 15, 0, 0]);
  assert.ok(b.y > 20, `pushed to ${b.y}`);
  assert.ok(Math.max(...b.log) > 7 && Math.max(...b.log) < 14, String(Math.max(...b.log)));
  assert.ok(a.y < b.y - 4);
  assert.ok(deepest < 0.6, String(deepest));
});

test('a head-on crash bounces both cars and neither passes through', () => {
  for (const speed of [15, 60, 138]) {
    const { a, b, nearest } = duel([0, 0, 0, speed], [0, 4 * speed, Math.PI, speed], { seconds: 4 });
    assert.ok(a.y < b.y, `${speed}: ${a.y} ${b.y}`);
    assert.ok(nearest < 5 + speed * 0.1);
    assert.ok(Math.abs(a.s.speed) < speed / 2 && Math.abs(b.s.speed) < speed / 2);
  }
});

test('a hit on the rear quarter spins the car', () => {
  const { a, b } = duel([0, 0, 0, 22], [1.2, 20, Math.PI / 2, 0]);
  assert.ok(Math.abs(b.s.heading - Math.PI / 2) > 0.3, String(b.s.heading));
  assert.ok(b.y > 20.5);
  assert.ok(a.s.speed < 15);
});

test('cars side by side at speed do not touch each other through network delay', () => {
  for (const oneWay of [20, 60, 100]) {
    const throttle = { ...idle, throttle: true };
    const { a, b } = duel([-1.15, 0, 0, 0], [1.15, 0, 0, 0], { oneWay, seconds: 6, keys: [throttle, throttle] });
    assert.equal(a.bumps + b.bumps, 0);
    assert.equal(a.s.speed, b.s.speed);
  }
});

test('the second grid row starts without running into the first', () => {
  const throttle = { ...idle, throttle: true };
  const { a, b } = duel([0, 0, 0, 0], [0, 4.5, 0, 0], { seconds: 5, keys: [throttle, throttle] });
  assert.ok(Math.abs(a.s.speed - b.s.speed) < 1.5, `${a.s.speed} ${b.s.speed}`);
});

test('steady pushing moves the other car; a paused car holds its ground', () => {
  const throttle = { ...idle, throttle: true };
  const pushed = duel([0, 0, 0, 0], [0, 6, 0, 0], { seconds: 5, keys: [throttle, idle] });
  assert.ok(pushed.b.y > 12, String(pushed.b.y));
  assert.ok(pushed.a.y < pushed.b.y - 3);
  const held = duel([0, 0, 0, 0], [0, 6, 0, 0], { seconds: 5, keys: [throttle, idle], paused: 1 });
  assert.equal(held.b.y, 6);
  assert.ok(held.a.y < 2.2, String(held.a.y));
  assert.ok(held.deepest < 0.3, String(held.deepest));
});

test('a report of a hit already felt locally changes nothing', () => {
  const contacts = new CarContacts();
  const s = { ...stopped(0), speed: 12 };
  contacts.receive(s, { dx: 0, dy: 8, v: 10, spin: 0 });
  assert.equal(s.speed, 12);
  contacts.receive(s, { dx: 0, dy: 8, v: 16, spin: 0 });
  assert.equal(s.speed, 16);
});

test('following closely never hits a phantom, on arrival or through a dropped connection', () => {
  const throttle = { ...idle, throttle: true };
  for (const outage of [[0, 0], [2000, 2300], [2000, 2700]])
    for (const oneWay of [20, 105]) {
      const { a, b } = duel([0, 0, 0, 40], [0, 8, 0, 40], { oneWay, seconds: 5, keys: [throttle, throttle], outage });
      assert.equal(a.bumps + b.bumps, 0, `${outage} at ${oneWay}`);
      assert.equal(a.s.speed, b.s.speed);
    }
});
