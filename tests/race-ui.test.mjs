import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, raceNotice } from '../src/race/ui/presentation.ts';

test('countdown follows remaining time even when joining a frame late', () => {
  assert.deepEqual([-2990, -2000, -501, 0, 899, 900].map(countdown), [
    3,
    2,
    1,
    'GO!',
    'GO!',
    null,
  ]);
});

test('online and solo effects share feedback without turning pickups into hits', () => {
  assert.equal(raceNotice('Mayın!'), raceNotice('Mayın'));
  assert.equal(raceNotice('Bomba'), 'Bomba isabet etti');
  for (const message of ['', 'Bomba aldın', 'Nitro doluyor', 'Kalkan korudu']) {
    assert.equal(raceNotice(message), message);
  }
});
