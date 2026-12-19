import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteMotion } from '../src/lib/remoteMotion.ts';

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
