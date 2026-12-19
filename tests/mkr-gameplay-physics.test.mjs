import assert from 'node:assert/strict';
import test from 'node:test';
import {
  drive,
  stopped,
  topSpeed,
  MAX_SPEED,
} from '../src/lib/drivePhysics.ts';
import { networkSession } from '../src/race/networkSession.ts';
import { presets, blank } from '../src/race/strategy/model.ts';
const input = { throttle: true, steer: 0, handbrake: false, brake: false };
const car = () => ({ ...stopped(), lng: 35.5, lat: 38.72 });
function round(s, strategy) {
  let receive;
  const session = networkSession(
    'me',
    ['me', 'other'],
    {
      placements: [],
      balances: { me: 100 },
      strategies: { me: strategy, other: presets.SPEEDSTER },
    },
    s,
    0,
    () => {},
    (fn) => {
      receive = fn;
      return () => {
        receive = null;
      };
    },
  );
  return { session, receive };
}
test('engine and turbo apply only to the verified driver, even during nitro', () => {
  const s = car(),
    free = car();
  const { session, receive } = round(s, presets.SPEEDSTER);
  drive(s, input, 0.01);
  drive(free, input, 0.01);
  assert.ok(Math.abs(s.speed - free.speed * 1.24) < 1e-10);
  assert.equal(topSpeed(free), MAX_SPEED);
  assert.equal(topSpeed(s), MAX_SPEED * 1.16);
  s.speed = topSpeed(s);
  drive(s, input, 0.01);
  assert.equal(s.speed, topSpeed(s));
  const now = Date.now();
  receive({
    type: 'race:effect',
    targetId: 'me',
    effect: 'nitro',
    endsAtMs: now + 2000,
  });
  session.move(s, now);
  assert.equal(s.speed, topSpeed(s));
  receive({ type: 'race:progress', playerId: 'other', nextGate: 7 });
  assert.ok(topSpeed(s) > MAX_SPEED);
  receive({ type: 'race:progress', playerId: 'me', nextGate: 7 });
  assert.equal(topSpeed(s), MAX_SPEED);
  session.close();
});
test('grip increases 15 percent and armor never shortens the server timer twice', () => {
  const s = car();
  const { session, receive } = round(s, presets.DEFENDER);
  s.speed = 20;
  s.slip = 0.2;
  drive(s, input, 0.01);
  assert.equal(s.slip, 0.2 * Math.exp(-16 * 1.15 * 0.01));
  const now = Date.now();
  receive({
    type: 'race:effect',
    targetId: 'me',
    effect: 'ice',
    endsAtMs: now + 1200,
  });
  session.move(s, now + 1100);
  assert.equal(s.slip, 0.22);
  s.slip = 0;
  session.move(s, now + 1201);
  assert.equal(s.slip, 0);
  session.close();
});
test('close, rematch, missing and malformed strategies leave free driving unchanged', () => {
  const s = car();
  const a = round(s, presets.SPEEDSTER);
  const b = round(s, presets.BALANCED);
  a.session.close();
  assert.equal(topSpeed(s), MAX_SPEED * 1.08);
  b.session.close();
  assert.equal(topSpeed(s), MAX_SPEED);
  for (const strategy of [
    undefined,
    null,
    { ...blank, engine: 3 },
    { ...presets.SPEEDSTER, bombs: 1 },
  ]) {
    const r = round(s, strategy);
    assert.equal(topSpeed(s), MAX_SPEED);
    const control = { ...s };
    drive(control, input, 0.02);
    drive(s, input, 0.02);
    assert.deepEqual(s, control);
    r.session.close();
  }
});
