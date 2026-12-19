import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFeed, faces } from '../src/market/billboards/feed.ts';
const rows = [{ id: 1, creativeId: 3, endTime: 500 }];
test('offline, active and expired rentals use only approved artwork', () => {
  assert.equal(createFeed().get().status, 'offline');
  assert.deepEqual(faces([], 0), [1, 5, 1]);
  assert.deepEqual(faces(rows, 499), [3, 5, 1]);
  assert.deepEqual(faces(rows, 500), [1, 5, 1]);
  assert.deepEqual(faces([{ ...rows[0], creativeId: 99 }], 100), [1, 5, 1]);
});
test('one shared poller, RPC fallback and stale reads after last unsubscribe', async () => {
  let calls = 0,
    fail = false,
    resolve;
  const f = createFeed(async () => {
    calls++;
    if (fail) throw Error();
    return { rows, timestamp: 123 };
  });
  const a = f.subscribe(() => {}),
    b = f.subscribe(() => {});
  try {
    await new Promise((r) => setImmediate(r));
    assert.equal(calls, 1);
    assert.equal(f.get().status, 'ready');
    fail = true;
    await f.refresh();
    assert.equal(f.get().status, 'error');
    assert.deepEqual(faces(f.get().rows, 0), [1, 5, 1]);
  } finally {
    a();
    b();
  }
  await f.refresh();
  assert.equal(calls, 2);
  const late = createFeed(() => new Promise((r) => (resolve = r)));
  const off = late.subscribe(() => assert.fail());
  off();
  resolve({ rows, timestamp: 123 });
  await new Promise((r) => setImmediate(r));
  assert.equal(late.get().rows.length, 0);
});
