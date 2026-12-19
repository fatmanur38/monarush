import assert from 'node:assert/strict';
import test from 'node:test';
import { networkSession } from '../src/race/networkSession.ts';
import { presets } from '../src/race/strategy/model.ts';
import { stockLabels } from '../src/race/strategy/stock.ts';
import { stopped } from '../src/lib/drivePhysics.ts';

function start(strategy) {
  const sent = [];
  let emit;
  const session = networkSession(
    'a',
    ['a', 'b'],
    { placements: [], balances: { a: 75 }, strategies: { a: strategy } },
    stopped(),
    0,
    (...args) => sent.push(args),
    (fn) => {
      emit = fn;
      return () => {};
    },
  );
  const inventory = (stock, playerId = 'a', item = null) =>
    emit({
      type: 'race:inventory',
      playerId,
      stock,
      energy: 65,
      nitroAt: 0,
      item,
      shield: false,
    });
  return {
    sent,
    inventory,
    key: session.kit.key,
    hud: () => session.kit.read(1),
  };
}
test('HUD shows confirmed stock in key order and awaits authoritative debits', () => {
  const { sent, inventory, key, hud } = start(presets.SABOTEUR);
  const stock = { bombs: 2, nitros: 1, shields: 1 };
  assert.deepEqual(
    stockLabels.map(([k, c]) => [c, hud().stock[k]]),
    [
      ['1', 2],
      ['2', 1],
      ['Shift', 1],
    ],
  );
  inventory(undefined, 'a', { itemId: 'crate', kind: 'boost' });
  for (const code of ['Digit1', 'Digit2', 'ShiftLeft', 'KeyF']) key(code);
  assert.deepEqual(
    sent,
    ['loadout:bomb', 'loadout:shield', 'nitro', 'crate'].map((itemId) => [
      'use',
      { itemId },
    ]),
  );
  assert.deepEqual(hud().stock, stock);
  assert.equal(hud().energy, 65);
  inventory({ ...stock, bombs: 0 }, 'b');
  inventory({ ...stock, shields: -1 });
  assert.deepEqual(hud().stock, stock);
  inventory({ ...stock, bombs: 1 });
  inventory({ ...stock, bombs: 1 });
  assert.equal(hud().stock.bombs, 1);
  assert.equal(hud().used, 2);
});
test('legacy inventory, rematch, and depleted stock keep regular nitro and crates usable', () => {
  const { sent, inventory, key, hud } = start();
  assert.equal(hud().stock, undefined);
  key('Digit1');
  key('Digit2');
  inventory({ bombs: 1, nitros: 0, shields: 0 });
  key('Numpad1');
  inventory({ bombs: 0, nitros: 0, shields: 0 });
  inventory(undefined, 'a', { itemId: 'box', kind: 'bomb' });
  for (const code of ['Digit1', 'Digit2', 'ShiftRight', 'KeyF']) key(code);
  assert.deepEqual(
    sent.map(([, p]) => p.itemId),
    ['loadout:bomb', 'nitro', 'box'],
  );
  assert.equal(start(presets.SABOTEUR).hud().stock.bombs, 2);
});
