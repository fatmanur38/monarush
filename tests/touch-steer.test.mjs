import assert from 'node:assert/strict';
import test from 'node:test';
import { touchSteer } from '../src/lib/touchSteer.ts';

test('the touch wheel is proportional, symmetric and full before its edge', () => {
  const at = (x) => touchSteer(x, 20, 200);
  assert.equal(at(120), 0);
  assert.equal(at(126), 0, 'a resting thumb does not steer');
  assert.ok(at(150) > 0 && at(150) < 0.4);
  assert.ok(at(170) > at(150));
  for (const x of [130, 150, 190]) assert.ok(Math.abs(at(x) + at(240 - x)) < 1e-9);
  assert.equal(at(202), 1);
  assert.equal(at(900), 1, 'the thumb may slide off the pad');
  assert.equal(at(-500), -1);
  assert.equal(touchSteer(10, 0, 0), 1, 'never NaN on a collapsed pad');
  assert.equal(touchSteer(0, 0, 0), 0);
});
