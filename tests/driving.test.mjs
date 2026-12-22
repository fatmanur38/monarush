import assert from 'node:assert/strict';
import test from 'node:test';
import { drive, driftAngle, stopped, hitWall, MAX_SPEED } from '../src/lib/drivePhysics.ts';
import { RoadNetwork } from '../src/lib/roads.ts';

const dt = 1 / 120;
function run(state, seconds, keys = {}) {
  const input = { throttle: false, brake: false, handbrake: false, steer: 0, ...keys };
  for (let i = 0; i < Math.round(seconds / dt); i++) drive(state, input, dt);
  return state;
}

test('steering builds progressively, with less lock at speed and no rotation at rest', () => {
  const steer = { steer: 1 };
  assert.equal(run(stopped(), 1, steer).heading, 0);
  const slow = run({ ...stopped(), speed: 10 }, dt, steer);
  assert.ok(slow.steering > 0 && slow.steering < 0.1);
  run(slow, 0.4, steer);
  const fast = run({ ...stopped(), speed: 40 }, 0.4, steer);
  assert.ok(fast.yawRate > 0 && fast.yawRate < slow.yawRate);
  assert.equal(driftAngle(slow), 0);
});

test('a powered handbrake turn breaks traction, then recovers on release', () => {
  for (const steer of [-1, 1]) {
    const s = run(stopped(), 2, { throttle: true });
    const grip = run({ ...s }, 0.7, { steer, throttle: true });
    run(s, 0.7, { steer, handbrake: true, throttle: true });
    assert.ok(s.speed > 10 && s.speed < grip.speed);
    assert.ok(driftAngle(s) > 25 && s.slip * steer > 0);
    assert.ok(Math.abs(s.heading - s.slip) < Math.abs(grip.heading - grip.slip));
    const counter = run({ ...s }, 0.45, { steer: -steer, handbrake: true, throttle: true });
    assert.ok(Math.abs(counter.slip) < Math.abs(s.slip));
    run(s, 0.5, { throttle: true });
    assert.ok(Math.abs(s.slip) < 0.01);
    assert.equal(driftAngle(s), 0);
  }
});

test('handbrake alone stops in a straight line and holds at rest', () => {
  const s = run({ ...stopped(), speed: 15 }, 2, { handbrake: true });
  assert.equal(s.speed, 0);
  assert.equal(s.heading, 0);
  assert.equal(run(s, 1, { throttle: true, handbrake: true }).speed, 0);
});

test('braking pauses before reverse and inverts steering in reverse', () => {
  const s = run({ ...stopped(), speed: 12 }, 0.9, { brake: true });
  assert.equal(Math.abs(s.speed), 0);
  run(s, 2, { brake: true, steer: 1 });
  assert.ok(s.speed < 0 && s.heading < 0);
  assert.equal(run(s, 60, { throttle: true }).speed, MAX_SPEED);
});

test('road contact preserves forward motion and respects intersecting road widths', () => {
  const road = new RoadNetwork();
  const feature = (type, coordinates) => ({
    properties: { class: type }, geometry: { type: 'LineString', coordinates },
  });
  const map = {
    getStyle: () => ({ sources: { streets: { type: 'vector' } } }),
    querySourceFeatures: () => [
      feature('primary', [[0, -0.002], [0, 0.002]]),
      feature('service', [[-0.002, 0], [0.002, 0]]),
    ],
  };
  road.maybeRefresh(map, 0, 0);
  const metre = 1 / 111320;
  // Vector tiles have no widths, so only the middle 3 m either side is certain.
  assert.equal(road.edge(2 * metre, 9 * metre), null);
  assert.equal(road.edge(16 * metre, 2 * metre), null);
  const edge = road.edge(14 * metre, 20 * metre);
  assert.ok(Math.abs(edge.lng / metre - 3) < 1e-6);
});

test('a wall stops a head-on car, lets a scrape continue and never holds a car leaving it', () => {
  const press = (heading, speed) => {
    const s = { ...stopped(heading), speed };
    for (let i = 0; i < 24; i++) hitWall(s, 0, 1, dt);
    return s;
  };
  assert.ok(press(0, 40).speed < 0.01);
  assert.equal(press(0, 40).heading, 0);
  const scrape = press(1.4, 40);
  assert.ok(scrape.speed > 25 && scrape.speed < 40);
  assert.ok(scrape.heading > 1.4 && scrape.heading < Math.PI / 2);
  assert.equal(press(Math.PI, 40).speed, 40);
  assert.equal(press(0, -5).speed, -5);
});
