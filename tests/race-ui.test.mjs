import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, raceNotice } from '../src/race/ui/presentation.ts';
import { standings } from '../src/race/ui/presentation.ts';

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


test('cancelled races have no winner even after a recorded finish', () => {
  const times = [
    { playerId: 'a', elapsedMs: 7500 },
    { playerId: 'b', elapsedMs: 7507 },
  ];
  assert.equal(standings(times, 'a', 'cancelled').winner, undefined);
  assert.equal(standings(times, 'a').title, 'Kazandın');
  assert.equal(standings(times, 'b').title, '2. sıradasın');
});

test('a timeout cannot promote an unfinished player', () => {
  const dnf = [{ playerId: 'a', dnf: true }];
  assert.equal(standings(dnf, 'a', 'timeout').title, 'Bitiremedin');
  assert.equal(standings(dnf, 'a', 'timeout').winner, undefined);
});
