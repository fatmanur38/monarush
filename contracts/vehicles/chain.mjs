import {
  createPublicClient,
  createWalletClient,
  custom,
  formatEther,
  http,
  isAddress,
  isAddressEqual,
  parseAbi,
  parseEventLogs,
  verifyMessage,
  zeroAddress,
} from 'viem';
import { monadTestnet as chain } from 'viem/chains';

export { formatEther, verifyMessage };
export const abi = parseAbi([
  'function vehiclePrice(uint256 vehicleId) pure returns (uint256)',
  'function ownsVehicle(address owner,uint256 vehicleId) view returns (bool)',
  'function buyVehicle(uint256 vehicleId) payable',
  'event VehiclePurchased(address indexed buyer,uint256 indexed vehicleId,uint256 price)',
]);
export const validAddress = (address) =>
  typeof address === 'string' &&
  isAddress(address) &&
  !isAddressEqual(address, zeroAddress);
export function publicRpc() {
  return createPublicClient({
    chain,
    cacheTime: 0,
    transport: http('https://testnet-rpc.monad.xyz', {
      timeout: 8000,
      retryCount: 1,
    }),
  });
}
export async function checkContract(client, address) {
  if (!validAddress(address)) throw Error('Garaj kontratı yapılandırılmadı.');
  if ((await client.getChainId()) !== 10143)
    throw Error('RPC ağı Monad Testnet olmalı.');
  const code = await client.getCode({ address });
  if (!code || code === '0x')
    throw Error('Bu adreste garaj kontratı bulunamadı.');
}
export function confirmed(receipt, hash, address, account, id, value) {
  return (
    receipt.status === 'success' &&
    receipt.transactionHash.toLowerCase() === hash.toLowerCase() &&
    receipt.to &&
    isAddressEqual(receipt.to, address) &&
    isAddressEqual(receipt.from, account) &&
    parseEventLogs({
      abi,
      eventName: 'VehiclePurchased',
      logs: receipt.logs,
      strict: true,
    }).some(
      (log) =>
        isAddressEqual(log.address, address) &&
        isAddressEqual(log.args.buyer, account) &&
        log.args.vehicleId === id &&
        log.args.price === value,
    )
  );
}
export function garageChain(address, provider, client = publicRpc()) {
  const contract = { address, abi };
  return {
    check: () => checkContract(client, address),
    price: (id) =>
      client.readContract({
        ...contract,
        functionName: 'vehiclePrice',
        args: [id],
      }),
    owns: (account, id) =>
      client.readContract({
        ...contract,
        functionName: 'ownsVehicle',
        args: [account, id],
      }),
    async prepare(account, id, value) {
      const { request } = await client.simulateContract({
        ...contract,
        account,
        functionName: 'buyVehicle',
        args: [id],
        value,
      });
      const wallet = createWalletClient({
        chain,
        account,
        transport: custom(provider, { retryCount: 0 }),
      });
      return () => wallet.writeContract(request);
    },
    async receipt(hash, account, id, value) {
      const result = await client.waitForTransactionReceipt({
        hash,
        timeout: 60000,
        checkReplacement: false,
      });
      if (result.status === 'reverted') return 'reverted';
      return confirmed(result, hash, address, account, id, value)
        ? 'confirmed'
        : 'invalid';
    },
  };
}
