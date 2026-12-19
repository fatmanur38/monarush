import {
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  http,
  keccak256,
  parseAbi,
  parseEventLogs,
  zeroAddress,
} from 'viem';
import { monadTestnet as chain } from 'viem/chains';

export const runtimeHash =
  '0xd6d434ab317cd880daae7b751fd4b3357968859d5518d9fbcaf5c6d25e08a839';
export const abi = parseAbi([
  'struct Rental { uint256 billboardId; address advertiser; uint256 creativeId; uint256 startTime; uint256 endTime; uint256 paidAmount; }',
  'function getPrice(uint256 billboardId) pure returns (uint256)',
  'function getBillboard(uint256 billboardId) view returns (Rental)',
  'function isAvailable(uint256 billboardId) view returns (bool)',
  'function rentBillboard(uint256 billboardId,uint256 creativeId) payable',
  'function recipient() view returns (address)',
  'function withdraw()',
  'event BillboardRented(uint256 indexed billboardId,address indexed advertiser,uint256 creativeId,uint256 endTime,uint256 paidAmount)',
]);
function ensure(ok, message) {
  if (!ok) throw Error(message);
}
export function market(address, rpc = 'https://testnet-rpc.monad.xyz') {
  address = getAddress(address);
  const config = { address, abi };
  const client = createPublicClient({
    chain,
    transport: http(rpc, { retryCount: 3, retryDelay: 250, timeout: 8000 }),
    cacheTime: 0,
    pollingInterval: 1000,
  });
  async function check() {
    ensure(
      chain.id === 10143 && (await client.getChainId()) === 10143,
      'Monad Testnet gerekli.',
    );
    const code = await client.getCode({ address });
    ensure(
      code && keccak256(code) === runtimeHash,
      'Reklam kontratı doğrulanamadı.',
    );
  }
  async function read() {
    await check();
    const block = await client.getBlock({ blockTag: 'finalized' });
    const rows = await Promise.all(
      [1, 2, 3].map(async (id) => {
        const call = (functionName) =>
          client.readContract({
            ...config,
            functionName,
            args: [BigInt(id)],
            blockNumber: block.number,
          });
        const [price, r] = await Promise.all([
          call('getPrice'),
          call('getBillboard'),
        ]);
        ensure(r.billboardId === BigInt(id), 'Alan eşleşmiyor.');
        return {
          id,
          price,
          creativeId: Number(r.creativeId),
          endTime: Number(r.endTime),
          advertiser: r.advertiser,
        };
      }),
    );
    return { rows, timestamp: Number(block.timestamp) };
  }
  async function account(provider, connect) {
    ensure(provider, 'Cüzdan bulunamadı.');
    const [selected] = await provider.request({
      method: connect ? 'eth_requestAccounts' : 'eth_accounts',
    });
    ensure(
      selected && getAddress(selected) !== zeroAddress,
      'Cüzdan bağlantısı gerekli.',
    );
    ensure(
      BigInt(await provider.request({ method: 'eth_chainId' })) === 10143n,
      'Monad Testnet (10143) seçin.',
    );
    return getAddress(selected);
  }
  async function rent(provider, advertiser, id, creative, price, onHash) {
    await check();
    ensure(
      (await account(provider, false)) === advertiser,
      'Hesap değişti. Yeniden bağlan.',
    );
    const wallet = createWalletClient({
      chain,
      account: advertiser,
      transport: custom(provider, { retryCount: 0 }),
    });
    const args = [BigInt(id), BigInt(creative)];
    const { request } = await client.simulateContract({
      ...config,
      functionName: 'rentBillboard',
      args,
      account: advertiser,
      value: price,
    });
    ensure((await account(provider, false)) === advertiser, 'Hesap değişti.');
    const hash = await wallet.writeContract({ ...request, chain });
    onHash(hash);
    return verify(hash, advertiser, id, creative, price);
  }
  async function verify(hash, advertiser, id, creative, price) {
    await check();
    const receipt = await client.waitForTransactionReceipt({
      hash,
      confirmations: 2,
      timeout: 60000,
    });
    ensure(
      receipt.status === 'success' &&
        receipt.transactionHash === hash &&
        getAddress(receipt.to) === address &&
        getAddress(receipt.from) === advertiser,
      'Ödeme doğrulanamadı.',
    );
    const logs = parseEventLogs({
      abi,
      eventName: 'BillboardRented',
      logs: receipt.logs.filter((l) => getAddress(l.address) === address),
    });
    const e = logs[0]?.args;
    ensure(
      logs.length === 1 &&
        e.billboardId === BigInt(id) &&
        e.advertiser === advertiser &&
        e.creativeId === BigInt(creative) &&
        e.paidAmount === price,
      'Kiralama olayı eşleşmiyor.',
    );
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    ensure(
      block.hash === receipt.blockHash &&
        block.timestamp + 86400n === e.endTime,
      'Blok eşleşmiyor.',
    );
    for (let i = 0; i < 20; i++) {
      if (
        (await client.getBlock({ blockTag: 'finalized' })).number >=
        receipt.blockNumber
      )
        break;
      if (i === 19) throw Error('Kesinleşme bekleniyor.');
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    const r = await client.readContract({
      ...config,
      functionName: 'getBillboard',
      args: [BigInt(id)],
      blockTag: 'finalized',
    });
    ensure(
      r.advertiser === advertiser &&
        r.billboardId === BigInt(id) &&
        r.startTime === block.timestamp &&
        r.endTime === e.endTime &&
        r.creativeId === e.creativeId &&
        r.paidAmount === price,
      'Zincir kaydı eşleşmiyor.',
    );
    return hash;
  }
  return { read, rent, verify, connect: (provider) => account(provider, true) };
}
