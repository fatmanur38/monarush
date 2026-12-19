import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import {
  createPublicClient,
  createWalletClient,
  encodeDeployData,
  getAddress,
  http,
  parseEther,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { monadTestnet } from 'viem/chains';
import {
  explorer,
  deploymentEnv,
  idleNonce,
  budget,
  save,
  finalized,
  guarded,
  json,
  requireSafe,
} from '../testnet.mjs';
import { checkRuntime } from './runtime.mjs';
import { checkContract, validAddress } from './chain.mjs';

await guarded(async () => {
  const dir = new URL('../', import.meta.url);
  const env = deploymentEnv();
  const journal = new URL('.env.vehicle-journal', dir);
  const file = new URL('deployments/vehicles.json', dir);
  requireSafe(!existsSync(file), 'Vehicle deployment already recorded.');
  execFileSync('forge', ['build', 'src/VehicleGarage.sol'], { cwd: dir });
  const artifact = json(
    new URL('out/VehicleGarage.sol/VehicleGarage.json', dir),
  );
  const { abi, bytecode } = artifact;
  const recipient = env.VEHICLE_RECIPIENT;
  requireSafe(
    validAddress(recipient),
    'Set the authorized VEHICLE_RECIPIENT address. No transaction sent.',
  );
  const data = encodeDeployData({
    abi,
    bytecode: bytecode.object,
    args: [recipient],
  });
  const transport = http(env.MONAD_RPC_URL, { retryCount: 0 });
  const client = createPublicClient({
    chain: monadTestnet,
    transport,
    cacheTime: 0,
  });
  requireSafe(
    monadTestnet.id === 10143 && (await client.getChainId()) === 10143,
    'Expected Monad Testnet 10143.',
  );
  let hash =
    env.VEHICLE_DEPLOY_TX || (existsSync(journal) && json(journal).hash);
  const key = env.MONAD_TEST_KEY_A;
  if (!hash) {
    requireSafe(
      !existsSync(journal),
      'Check previous vehicle deployment before retrying.',
    );
    requireSafe(
      !!key,
      'No authorized test account configured. No transaction sent.',
    );
    const account = privateKeyToAccount(key);
    const nonce = await idleNonce(client, account.address);
    const gas = await client.estimateGas({ account, data });
    await budget(client, account.address, gas);
    console.log({
      deployer: account.address,
      recipient,
      nonce,
      gas: String(gas),
    });
    requireSafe(
      process.argv[2] === '--broadcast-monad-testnet' &&
        env.VEHICLE_RESERVED_NONCE === String(nonce),
      'Preflight only. Coordinate and reserve this nonce before broadcasting.',
    );
    const wallet = createWalletClient({
      account,
      chain: monadTestnet,
      transport,
    });
    writeFileSync(journal, '{}', { flag: 'wx', mode: 0o600 });
    hash = await wallet.sendTransaction({
      data,
      nonce,
      gas: (gas * 12n) / 10n,
    });
    save(journal, { hash });
    console.log(explorer + '/tx/' + hash);
  }
  const receipt = await client.waitForTransactionReceipt({
    hash,
    timeout: 90000,
  });
  const address = receipt.contractAddress;
  const tx = await client.getTransaction({ hash });
  requireSafe(
    receipt.status === 'success' &&
      receipt.transactionHash === hash &&
      (!key || getAddress(tx.from) === privateKeyToAccount(key).address) &&
      tx.to === null &&
      tx.input.toLowerCase() === data.toLowerCase() &&
      !!address,
    'Deployment mismatch.',
  );
  await finalized(client, receipt);
  await checkContract(client, address);
  checkRuntime(
    artifact,
    recipient,
    await client.getCode({ address, blockNumber: receipt.blockNumber }),
  );
  const read = (functionName, args = []) =>
    client.readContract({ address, abi, functionName, args });
  requireSafe(
    (await read('recipient')) === getAddress(recipient) &&
      (await read('vehiclePrice', [0n])) === 0n &&
      (await read('vehiclePrice', [1n])) === parseEther('0.01') &&
      (await read('ownsVehicle', [recipient, 0n])),
    'Unexpected vehicle configuration.',
  );
  const record = {
    chainId: 10143,
    address,
    recipient,
    deployer: tx.from,
    hash,
    blockNumber: String(receipt.blockNumber),
    gasUsed: String(receipt.gasUsed),
    blockHash: receipt.blockHash,
    explorer: explorer + '/tx/' + hash,
  };
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  console.log(record);
});
