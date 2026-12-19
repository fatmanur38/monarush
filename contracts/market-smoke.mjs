import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createPublicClient, createWalletClient, http } from 'viem';
import { monadTestnet as chain } from 'viem/chains';
import { checkPayment } from './market-check.mjs';
import { json } from './testnet.mjs';

const rpc = 'http://127.0.0.1:18587';
const dir = mkdtempSync(tmpdir() + '/monarush-');
const child = spawn(
  'anvil',
  [
    '--silent',
    '--host',
    '127.0.0.1',
    '--port',
    '18587',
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
    cacheTime: 0,
    pollingInterval: 200,
  });
  assert.equal(child.exitCode, null);
  assert.match(
    await client.request({ method: 'web3_clientVersion' }),
    /anvil/i,
  );
  const [recipient, account] = await client.request({ method: 'eth_accounts' });
  const wallet = createWalletClient({ account, chain, transport });
  for (const [action, name] of [
    ['taxi', 'VehicleGarage'],
    ['billboard', 'BillboardMarket'],
  ]) {
    const { abi, bytecode } = json(
      new URL('./out/' + name + '.sol/' + name + '.json', import.meta.url),
    );
    const hash = await wallet.deployContract({
      abi,
      bytecode: bytecode.object,
      args: [recipient],
    });
    const { contractAddress: address } = await client.waitForTransactionReceipt(
      { hash, confirmations: 4 },
    );
    const file = dir + '/' + action + '.json';
    const args = { client, wallet, rpc, action, address, recipient, file };
    const count = () =>
      client.getTransactionCount({ address: account, blockTag: 'pending' });
    const before = await count();
    await checkPayment(args);
    assert.equal(await count(), before);
    await checkPayment({ ...args, broadcast: true });
    assert.equal(json(file).verified, true);
    await checkPayment({ ...args, broadcast: true });
    await checkPayment({ ...args, file: file + '.new', broadcast: true });
    assert.equal(await count(), before + 1);
    console.log('Anvil', action, 'verified, retry did not pay twice');
  }
} finally {
  child.kill();
  rmSync(dir, { recursive: true, force: true });
}
