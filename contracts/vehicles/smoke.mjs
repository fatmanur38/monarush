import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createPublicClient, createWalletClient, http } from 'viem';
import { monadTestnet as chain } from 'viem/chains';
import { garageChain } from './chain.mjs';
import { checkRuntime } from './runtime.mjs';
import { parseEther } from 'viem';
// Isolated loopback only, with the Testnet chain ID to exercise wallet checks.
const rpc = 'http://127.0.0.1:18584';
const child = spawn(
  'anvil',
  [
    '--silent',
    '--host',
    '127.0.0.1',
    '--port',
    '18584',
    '--chain-id',
    '10143',
    '--slots-in-an-epoch',
    '1',
    '--block-time',
    '1',
  ],
  { stdio: 'ignore' },
);
try {
  await sleep(1000);
  const transport = http(rpc);
  const client = createPublicClient({
    chain,
    transport,
    pollingInterval: 200,
    cacheTime: 0,
  });
  assert.equal(child.exitCode, null);
  assert.equal(await client.getChainId(), 10143);
  assert.match(
    await client.request({ method: 'web3_clientVersion' }),
    /anvil/i,
  );
  const [owner, buyer] = await client.request({ method: 'eth_accounts' });
  const wallet = createWalletClient({ account: owner, chain, transport });
  const artifact = JSON.parse(
    readFileSync(
      new URL('../out/VehicleGarage.sol/VehicleGarage.json', import.meta.url),
    ),
  );
  const deployment = await wallet.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode.object,
    args: [owner],
  });
  const { contractAddress: address } = await client.waitForTransactionReceipt({
    hash: deployment,
  });
  const code = await client.getCode({ address });
  checkRuntime(artifact, owner, code);
  assert.throws(() => checkRuntime(artifact, buyer, code));
  const garage = garageChain(address, client, client);
  await garage.check();
  assert.equal(await garage.price(0n), 0n);
  assert.equal(await garage.owns(buyer, 0n), true);
  assert.equal(await garage.owns(buyer, 1n), false);
  const price = await garage.price(1n);
  assert.equal(price, parseEther('0.01'));
  await assert.rejects(garage.prepare(buyer, 1n, price - 1n));
  const send = await garage.prepare(buyer, 1n, price);
  const hash = await send();
  assert.equal(await garage.receipt(hash, buyer, 1n, price), 'confirmed');
  assert.equal(await garage.receipt(hash, owner, 1n, price), 'invalid');
  assert.equal(await garage.owns(buyer, 1n), true);
  assert.equal(await garage.owns(owner, 1n), false);
  await assert.rejects(garage.prepare(buyer, 1n, price));
  console.log(
    'Anvil taxi purchase, event and ownership verified. Gas',
    String((await client.getTransactionReceipt({ hash })).gasUsed),
  );
} finally {
  child.kill();
}
