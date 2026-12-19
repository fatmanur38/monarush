import test from 'node:test';
import assert from 'node:assert/strict';
import {
  presets,
  cost,
  validStrategy,
  planFor,
  products,
  stats,
} from '../src/race/strategy/model.ts';
const base = presets.BALANCED;
test('default strategy costs 200 MKR, preserves wire order and mirrors slots', () => {
  assert.equal(cost(base), 200);
  assert.deepEqual(
    Object.keys(base),
    'engine turbo tires armor bombs nitros shields trapType primarySlot fallbackSlot'.split(
      ' ',
    ),
  );
  const p = planFor({ ...base, bombs: 0, trapType: 3, primarySlot: 4 });
  assert.deepEqual([p.trapType, p.primarySlot, p.fallbackSlot], [3, 4, 10]);
  assert.equal(p.strategy.primarySlot, 4);
  assert.equal(stats(base)[0][1], '540 km/h');
});
test('products, budget and distinct sabotage slots are bounded', () => {
  const empty = { ...base, engine: 0, turbo: 0, bombs: 0, nitros: 0 };
  for (const [k, { max }] of Object.entries(products)) {
    for (const bad of [-1, 0.5, NaN, Infinity, '1', max + 1])
      assert.equal(validStrategy({ ...empty, [k]: bad }), false);
    assert.equal(validStrategy({ ...empty, [k]: max }), true);
  }
  for (const patch of [
    { tires: 1 },
    { primarySlot: 2 },
    { fallbackSlot: 15 },
    { primarySlot: 10 },
    { trapType: 0 },
    { trapType: 4 },
    { extra: 1 },
  ])
    assert.throws(() => planFor({ ...base, ...patch }));
  assert.deepEqual(
    [1, 2, 3].map((trapType) => cost({ ...empty, trapType })),
    [25, 20, 30],
  );
});
test('each preset validates, new rounds get independent strategies', () => {
  for (const s of Object.values(presets)) assert.ok(validStrategy(s));
  const p = planFor();
  p.strategy.bombs = 0;
  assert.equal(planFor().strategy.bombs, 1);
});
