import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createPublicClient, createWalletClient, http } from 'viem';
import { monadTestnet as chain } from 'viem/chains';
import { market } from './adapter.mjs';
// Isolated loopback only, with the Testnet chain ID to exercise wallet checks.
const rpc = 'http://127.0.0.1:18583';
const child = spawn(
  'anvil',
  [
    '--silent',
    '--host',
    '127.0.0.1',
    '--port',
    '18583',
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
  const [account] = await client.request({ method: 'eth_accounts' });
  const wallet = createWalletClient({ account, chain, transport });
  const { abi, bytecode } = JSON.parse(
    readFileSync(
      new URL(
        '../out/BillboardMarket.sol/BillboardMarket.json',
        import.meta.url,
      ),
    ),
  );
  const hash = await wallet.deployContract({
    abi,
    bytecode: bytecode.object,
    args: [account],
  });
  const { contractAddress } = await client.waitForTransactionReceipt({
    hash,
    confirmations: 4,
  });
  const provider = {
    request: ({ method, params }) =>
      client.request({
        method: method === 'eth_requestAccounts' ? 'eth_accounts' : method,
        params,
      }),
  };
  const api = market(contractAddress, rpc);
  const actor = await api.connect(provider);
  const { rows } = await api.read();
  assert.deepEqual(
    rows.map((r) => r.price),
    [5000000000000000n, 8000000000000000n, 10000000000000000n],
  );
  const tx = await api.rent(provider, actor, 1, 2, rows[0].price, () => {});
  const after = (await api.read()).rows;
  assert.equal(after[0].creativeId, 2); // MAKAROCOIN
  assert.equal(after[0].advertiser, actor);
  assert.deepEqual(after.slice(1), rows.slice(1));
  for (const id of [1n, 2n, 3n]) {
    assert.equal(
      await client.readContract({
        address: contractAddress,
        abi,
        functionName: 'isAvailable',
        args: [id],
      }),
      id !== 1n,
    );
  }
  console.log(
    'Anvil rental gas',
    String((await client.getTransactionReceipt({ hash: tx })).gasUsed),
  );
  await assert.rejects(api.verify(tx, actor, 1, 5, rows[0].price));
  await assert.rejects(
    api.rent(provider, actor, 1, 4, rows[0].price, () => {}),
  );
  console.log(
    'Anvil only: payment, receipt, event, readback, wrong creative and double sale checked',
  );
} finally {
  child.kill();
}
