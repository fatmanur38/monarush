import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import {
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
  finalized,
  guarded,
  json,
  requireSafe,
} from '../testnet.mjs';
import { checkContract, publicRpc, validAddress } from './chain.mjs';

await guarded(async () => {
  const dir = new URL('../', import.meta.url);
  const file = new URL('deployments/vehicles.json', dir);
  requireSafe(!existsSync(file), 'Vehicle deployment already recorded.');
  execFileSync('forge', ['build', 'src/VehicleGarage.sol'], { cwd: dir });
  const { abi, bytecode } = json(
    new URL('out/VehicleGarage.sol/VehicleGarage.json', dir),
  );
  const recipient = process.env.VEHICLE_RECIPIENT;
  requireSafe(
    validAddress(recipient),
    'Set the authorized VEHICLE_RECIPIENT address. No transaction sent.',
  );
  const data = encodeDeployData({
    abi,
    bytecode: bytecode.object,
    args: [recipient],
  });
  const client = publicRpc();
  requireSafe(
    monadTestnet.id === 10143 && (await client.getChainId()) === 10143,
    'Expected Monad Testnet 10143.',
  );
  let hash = process.env.VEHICLE_DEPLOY_TX;
  if (!hash) {
    const key = process.env.MONAD_TEST_KEY_A;
    requireSafe(
      !!key,
      'No authorized test account configured. No transaction sent.',
    );
    const account = privateKeyToAccount(key);
    const latest = await client.getTransactionCount({
      address: account.address,
      blockTag: 'latest',
    });
    const nonce = await client.getTransactionCount({
      address: account.address,
      blockTag: 'pending',
    });
    requireSafe(nonce === latest, 'Deployer has a pending transaction.');
    const gas = await client.estimateGas({ account, data });
    console.log({
      deployer: account.address,
      recipient,
      nonce,
      gas: String(gas),
    });
    requireSafe(
      process.argv[2] === '--broadcast-monad-testnet' &&
        process.env.VEHICLE_RESERVED_NONCE === String(nonce),
      'Preflight only. Coordinate and reserve this nonce before broadcasting.',
    );
    const wallet = createWalletClient({
      account,
      chain: monadTestnet,
      transport: http('https://testnet-rpc.monad.xyz', { retryCount: 0 }),
    });
    hash = await wallet.sendTransaction({ data, nonce, gas });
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
      tx.to === null &&
      tx.input.toLowerCase() === data.toLowerCase() &&
      !!address,
    'Deployment mismatch.',
  );
  await finalized(client, receipt);
  await checkContract(client, address);
  const read = (functionName, args = []) =>
    client.readContract({ address, abi, functionName, args });
  requireSafe(
    (await read('recipient')) === getAddress(recipient) &&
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
    blockHash: receipt.blockHash,
    explorer: explorer + '/tx/' + hash,
  };
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  console.log(record);
});
