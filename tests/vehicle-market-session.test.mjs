import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createVehicleOwnership } from '../server/vehicleOwnership.mjs';
const { generatePrivateKey, privateKeyToAccount } = createRequire(
  new URL('../contracts/package.json', import.meta.url),
)('viem/accounts');
const wallet = privateKeyToAccount(generatePrivateKey());
const contract = '0x' + '33'.repeat(20);
const info = {
  room: 'ABCD',
  playerId: 'A',
  address: wallet.address,
  modelKey: 'linea',
};
function setup() {
  const socket = {};
  const client = {
    reads: 0,
    getChainId: async () => 10143,
    getCode: async () => '0x12',
    readContract: async ({ address, functionName, args }) => {
      client.reads++;
      assert.deepEqual(
        [address, functionName, args],
        [contract, 'ownsVehicle', [wallet.address, 1n]],
      );
      return true;
    },
  };
  const time = { value: 0 };
  const api = createVehicleOwnership({
    client,
    contract,
    now: () => time.value,
  });
  const sign = () =>
    wallet.signMessage({ message: api.challenge(socket, info).message });
  return { api, client, socket, sign, time };
}
test('signature grants one socket only, without RPC on positions', async () => {
  const { api, client, socket, sign } = setup();
  assert.ok(api.canUse(socket, 'rio'));
  assert.ok(!api.canUse(socket, 'linea'));
  assert.ok(!api.canUse(socket, 'other'));
  const signature = await sign();
  assert.deepEqual(
    await Promise.all([
      api.prove(socket, signature),
      api.prove(socket, signature),
    ]),
    [true, false],
  );
  for (let i = 0; i < 50; i++) assert.ok(api.canUse(socket, 'linea'));
  assert.equal(client.reads, 1);
  const other = {};
  api.challenge(other, info);
  assert.ok(!(await api.prove(other, signature)));
  assert.ok(!api.canUse(other, 'linea'));
  api.clear(socket);
  assert.ok(!api.canUse(socket, 'linea'));
});
test('expired or replaced challenge never reads RPC', async () => {
  const { api, client, socket, sign, time } = setup();
  const signature = await sign();
  await sign();
  assert.ok(!(await api.prove(socket, signature)));
  const expired = await sign();
  time.value += 60000;
  assert.ok(!(await api.prove(socket, expired)));
  assert.equal(client.reads, 0);
});
test('non-owner, RPC failure and disconnect during RPC fail closed', async () => {
  const { api, client, socket, sign } = setup();
  for (const read of [
    async () => false,
    async () => {
      throw Error();
    },
    async () => {
      api.clear(socket);
      return true;
    },
  ]) {
    client.readContract = read;
    assert.ok(!(await api.prove(socket, await sign())));
    assert.ok(!api.canUse(socket, 'linea'));
  }
});
