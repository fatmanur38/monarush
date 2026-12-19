// Dedicated Testnet account only. Never use the race deployer.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import {
  createPublicClient,
  createWalletClient,
  getAddress,
  http,
  keccak256,
  zeroAddress,
} from 'viem';
import { monadTestnet as chain } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { runtimeHash } from './adapter.mjs';
const file = new URL('../deployments/billboards.json', import.meta.url);
const journal = new URL('../.env.billboard-journal', import.meta.url);
const read = (url) => JSON.parse(readFileSync(url, 'utf8'));
async function deploy() {
  const artifact = read(
    new URL('../out/BillboardMarket.sol/BillboardMarket.json', import.meta.url),
  );
  if (
    keccak256(artifact.deployedBytecode.object) !== runtimeHash ||
    read(file).contractAddress
  )
    throw Error();
  const transport = http('https://testnet-rpc.monad.xyz', { retryCount: 0 });
  const client = createPublicClient({ chain, transport, cacheTime: 0 });
  if (chain.id !== 10143 || (await client.getChainId()) !== 10143)
    throw Error();
  const recipient = getAddress(process.env.BILLBOARD_RECIPIENT);
  if (recipient === zeroAddress) throw Error();
  const account = privateKeyToAccount(process.env.BILLBOARD_TEST_KEY);
  for (const key of [
    process.env.MONAD_TEST_KEY_A,
    process.env.MONAD_TEST_KEY_B,
  ]) {
    if (key && privateKeyToAccount(key).address === account.address)
      throw Error();
  }
  const wallet = createWalletClient({ account, chain, transport });
  const args = {
    abi: artifact.abi,
    bytecode: artifact.bytecode.object,
    args: [recipient],
  };
  let hash = existsSync(journal) ? read(journal).hash : undefined;
  if (!hash) {
    const { encodeDeployData } = await import('viem');
    const gas = await client.estimateGas({
      account,
      data: encodeDeployData(args),
    });
    if (
      (await client.getBalance({ address: account.address })) <
      gas * (await client.getGasPrice()) * 2n
    )
      throw Error();
    console.log('Testnet 10143, estimated gas', String(gas));
    if (!process.argv.includes('--broadcast-billboard-testnet')) return;
    writeFileSync(journal, '{}', { flag: 'wx', mode: 0o600 });
    hash = await wallet.deployContract(args);
    writeFileSync(journal, JSON.stringify({ hash }));
    console.log('https://testnet.monadscan.com/tx/' + hash);
  }
  const r = await client.waitForTransactionReceipt({
    hash,
    confirmations: 2,
    timeout: 60000,
  });
  const address = r.contractAddress;
  if (
    !address ||
    r.transactionHash !== hash ||
    r.status !== 'success' ||
    getAddress(r.from) !== account.address
  )
    throw Error();
  for (let i = 0; i < 30; i++) {
    if (
      (await client.getBlock({ blockTag: 'finalized' })).number >= r.blockNumber
    )
      break;
    if (i === 29) throw Error();
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (
    (await client.getBlock({ blockNumber: r.blockNumber })).hash !==
      r.blockHash ||
    keccak256(await client.getCode({ address, blockNumber: r.blockNumber })) !==
      runtimeHash ||
    (await client.readContract({
      address,
      abi: artifact.abi,
      functionName: 'recipient',
    })) !== recipient
  )
    throw Error();
  writeFileSync(
    file,
    JSON.stringify(
      {
        ...read(file),
        contractAddress: address,
        deploymentTransactionHash: hash,
        recipient,
      },
      null,
      2,
    ) + '\n',
  );
  console.log('Verified', address);
}
deploy().catch(() => {
  console.error(
    'Deployment not verified. Check dedicated test account, build, recipient and journal before retrying.',
  );
  process.exitCode = 1;
});
