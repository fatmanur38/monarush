import { existsSync, writeFileSync } from 'node:fs';
import { getAddress, parseEther } from 'viem';
import { abi as garageAbi, garageChain } from './vehicles/chain.mjs';
import { checkRuntime } from './vehicles/runtime.mjs';
import { abi as boardAbi, market } from './billboards/adapter.mjs';
import {
  explorer,
  idleNonce,
  finalized,
  json,
  save,
  requireSafe,
} from './testnet.mjs';

// Exactly one action per invocation. An interrupted run can only verify the same hash.
export async function checkPayment({
  client,
  wallet,
  rpc,
  action,
  address,
  recipient,
  file,
  broadcast,
}) {
  requireSafe(
    (await client.getChainId()) === 10143 && wallet.chain.id === 10143,
    'Expected Testnet 10143',
  );
  const taxi = action === 'taxi';
  requireSafe(taxi || action === 'billboard', 'Select taxi or billboard');
  const buyer = getAddress(wallet.account.address);
  const garage = garageChain(address, undefined, client);
  const board = market(address, rpc);
  const call = (functionName) =>
    client.readContract({ address, abi: boardAbi, functionName, args: [1n] });
  const value = parseEther(taxi ? '0.01' : '0.005');
  if (taxi) {
    const artifact = json(
      new URL('./out/VehicleGarage.sol/VehicleGarage.json', import.meta.url),
    );
    checkRuntime(artifact, recipient, await client.getCode({ address }));
    requireSafe((await garage.price(1n)) === value, 'Unexpected taxi price');
  } else {
    const { rows } = await board.read();
    requireSafe(
      rows[0].price === value &&
        (await client.readContract({
          address,
          abi: boardAbi,
          functionName: 'recipient',
        })) === getAddress(recipient),
      'Check billboard price and recipient',
    );
  }
  let proof;
  const recovering = existsSync(file);
  if (recovering) {
    proof = json(file);
    requireSafe(
      proof.action === action &&
        proof.buyer === buyer &&
        proof.address === address &&
        proof.hash,
      'Check existing payment record before retrying',
    );
  } else {
    if (taxi && (await garage.owns(buyer, 1n)))
      return console.log('Already owned. No purchase.');
    if (!taxi && !(await call('isAvailable')))
      return console.log('Board 1 occupied. No rental.');
    const nonce = await idleNonce(client, buyer);
    const request = {
      address,
      value,
      account: wallet.account,
      ...(taxi
        ? { abi: garageAbi, functionName: 'buyVehicle', args: [1n] }
        : { abi: boardAbi, functionName: 'rentBillboard', args: [1n, 2n] }),
    };
    const gas = await client.estimateContractGas(request);
    requireSafe(
      (await client.getBalance({ address: buyer })) >=
        value + gas * 2n * (await client.getGasPrice()),
      'Insufficient test MON including gas reserve',
    );
    console.log(
      action,
      address,
      'wei',
      String(value),
      'estimated gas',
      String(gas),
    );
    if (!broadcast) return;
    proof = {
      chainId: 10143,
      action,
      address,
      buyer,
      wei: String(value),
      nonce,
      started: Date.now(),
      verified: false,
    };
    writeFileSync(file, JSON.stringify(proof), { flag: 'wx', mode: 0o600 });
    proof.hash = await wallet.writeContract({
      ...request,
      nonce,
      gas: (gas * 12n) / 10n,
    });
    if (rpc.startsWith('https:'))
      proof.explorer = explorer + '/tx/' + proof.hash;
    save(file, proof);
    console.log(action, proof.hash);
  }
  const r = await client.waitForTransactionReceipt({
    hash: proof.hash,
    confirmations: 2,
    timeout: 60000,
  });
  if (!recovering) proof.confirmedMs = Date.now() - proof.started;
  Object.assign(proof, {
    blockNumber: String(r.blockNumber),
    status: r.status,
    gasUsed: String(r.gasUsed),
  });
  save(file, proof);
  const block = await finalized(client, r);
  requireSafe(
    r.status === 'success' && r.transactionHash === proof.hash,
    'Payment failed',
  );
  if (taxi) {
    requireSafe(
      (await garage.receipt(proof.hash, buyer, 1n, value)) === 'confirmed' &&
        (await garage.owns(buyer, 1n)),
      'Ownership verification failed',
    );
    proof.vehicleId = 1;
  } else {
    await board.verify(proof.hash, buyer, 1, 2, value);
    const { rows } = await board.read();
    requireSafe(
      rows[0].advertiser === buyer &&
        rows[0].creativeId === 2 &&
        !(await call('isAvailable')),
      'Rental readback failed',
    );
    Object.assign(proof, {
      billboardId: 1,
      creativeId: 2,
      startTime: Number(block.timestamp),
      endTime: rows[0].endTime,
    });
  }
  proof.verified = true;
  save(file, proof);
}
