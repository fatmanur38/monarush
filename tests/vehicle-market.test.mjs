import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { createGarage } from '../src/lib/vehicleOwnership.ts';
import { abi, confirmed, checkContract } from '../contracts/vehicles/chain.mjs';
const { encodeEventTopics, numberToHex } = createRequire(
  new URL('../contracts/package.json', import.meta.url),
)('viem');
const address = '0x' + '11'.repeat(20),
  buyer = '0x' + '22'.repeat(20),
  hash = '0x' + 'ab'.repeat(32);
function fixture() {
  const wallet = new EventEmitter();
  wallet.chain = 10143;
  wallet.request = async ({ method }) =>
    method === 'eth_chainId' ? wallet.chain : [buyer];
  const chain = {
    sends: 0,
    owned: false,
    check: async () => {},
    price: async () => 10n,
    owns: async () => chain.owned,
    prepare: async (account, id, price) => {
      assert.deepEqual([account, id, price], [buyer, 1n, 10n]);
      return async () => {
        chain.sends++;
        return hash;
      };
    },
    receipt: async () => {
      chain.owned = true;
      return 'confirmed';
    },
  };
  return { wallet, chain, garage: createGarage(address, () => chain) };
}
test('free starter without wallet, paid selection unavailable without contract', async () => {
  const garage = createGarage('');
  assert.ok(garage.select(0, () => {}));
  assert.equal(
    garage.select(1, () => {}),
    false,
  );
  await garage.connect();
  assert.match(garage.snapshot().message, /kapalı/);
});
test('wrong network and missing bytecode fail closed', async () => {
  const { wallet, garage } = fixture();
  wallet.chain = 1;
  await garage.connect(wallet);
  assert.match(garage.snapshot().message, /10143/);
  assert.equal(garage.canUse(1), false);
  await assert.rejects(
    checkContract(
      { getChainId: async () => 10143, getCode: async () => '0x' },
      address,
    ),
  );
});
test('wallet rejection releases lock', async () => {
  const { wallet, chain, garage } = fixture();
  await garage.connect(wallet);
  chain.prepare = async () => async () => {
    throw { code: 4001 };
  };
  await garage.buy(1);
  assert.match(garage.snapshot().message, /reddedildi/);
  assert.equal(garage.snapshot().busy, false);
  assert.equal(garage.canUse(1), false);
});
for (const result of ['invalid', 'reverted'])
  test('receipt ' + result + ' cannot grant access', async () => {
    const { wallet, chain, garage } = fixture();
    await garage.connect(wallet);
    chain.receipt = async () => result;
    await garage.buy(1);
    assert.equal(garage.canUse(1), false);
    assert.equal(garage.snapshot().pending, undefined);
  });
test('timeout, double click and receipt retry send once, new session rereads ownership', async () => {
  const { wallet, chain, garage } = fixture();
  await garage.connect(wallet);
  const confirm = chain.receipt;
  chain.receipt = async () => {
    throw Error('timeout');
  };
  await Promise.all([garage.buy(1), garage.buy(1)]);
  assert.equal(garage.snapshot().hash, hash);
  assert.equal(garage.snapshot().pending, 1);
  assert.equal(garage.canUse(1), false);
  chain.receipt = confirm;
  await garage.buy(1);
  assert.ok(garage.canUse(1));
  assert.equal(chain.sends, 1);
  const next = createGarage(address, () => chain);
  assert.equal(next.canUse(1), false);
  await next.connect(wallet);
  assert.ok(next.canUse(1));
  let reset = false;
  next.select(1, () => {
    reset = true;
  });
  wallet.emit('accountsChanged', []);
  assert.ok(reset);
  assert.equal(next.canUse(1), false);
});
test('network change during confirmation invalidates late result', async () => {
  const { wallet, chain, garage } = fixture();
  await garage.connect(wallet);
  chain.receipt = async () => {
    wallet.emit('chainChanged', '0x1');
    return 'confirmed';
  };
  await garage.buy(1);
  assert.equal(garage.canUse(1), false);
  assert.equal(garage.snapshot().account, undefined);
});
test('price changes require fresh confirmation', async () => {
  const { wallet, chain, garage } = fixture();
  await garage.connect(wallet);
  chain.price = async () => 20n;
  await garage.buy(1);
  assert.equal(chain.sends, 0);
  assert.equal(garage.snapshot().quotes[1].price, 20n);
});
test('receipt binds exact transaction, emitter, buyer, ID and price', () => {
  const topics = encodeEventTopics({
    abi,
    eventName: 'VehiclePurchased',
    args: [buyer, 1n],
  });
  const log = { address, topics, data: numberToHex(10n, { size: 32 }) };
  const receipt = {
    from: buyer,
    to: address,
    status: 'success',
    transactionHash: hash,
    logs: [log],
  };
  const valid = (patch = {}, id = 1n, price = 10n) =>
    confirmed({ ...receipt, ...patch }, hash, address, buyer, id, price);
  assert.ok(valid());
  for (const patch of [
    { from: address },
    { to: buyer },
    { transactionHash: '0x00' },
    { logs: [{ ...log, address: buyer }] },
    { logs: [] },
    { status: 'reverted' },
  ])
    assert.ok(!valid(patch));
  assert.ok(!valid({}, 2n));
  assert.ok(!valid({}, 1n, 11n));
});
