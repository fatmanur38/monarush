import {
  build,
  deploymentEnv,
  guarded,
  json,
  requireSafe,
  setup,
} from './testnet.mjs';
import { checkPayment } from './market-check.mjs';

await guarded(async () => {
  const [, , action, flag] = process.argv;
  requireSafe(
    ['taxi', 'billboard'].includes(action),
    'Select taxi or billboard',
  );
  build();
  const { client, wallet, rpc } = await setup();
  const buyer = wallet('B');
  requireSafe(
    wallet('A').account.address !== buyer.account.address,
    'Use distinct wallets',
  );
  const taxi = action === 'taxi';
  const record = json(
    new URL(
      taxi ? './deployments/vehicles.json' : './deployments/billboards.json',
      import.meta.url,
    ),
  );
  const address = taxi ? record.address : record.contractAddress;
  const hash = taxi ? record.hash : record.deploymentTransactionHash;
  const env = deploymentEnv();
  const recipient = taxi ? env.VEHICLE_RECIPIENT : env.BILLBOARD_RECIPIENT;
  requireSafe(
    record.chainId === 10143 &&
      address &&
      hash &&
      recipient &&
      record.recipient.toLowerCase() === recipient.toLowerCase(),
    'Check deployment and recipient',
  );
  const receipt = await client.getTransactionReceipt({ hash });
  requireSafe(
    receipt.status === 'success' &&
      receipt.contractAddress.toLowerCase() === address.toLowerCase(),
    'Invalid deployment receipt',
  );
  await checkPayment({
    client,
    wallet: buyer,
    rpc,
    address,
    recipient,
    action,
    file: new URL('./deployments/payment-' + action + '.json', import.meta.url),
    broadcast: flag === '--broadcast-monad-testnet',
  });
});
