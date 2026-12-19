import { address, injected, market } from './vehicleOwnership';

export const vehicleAccess = {
  account: () => market.canUse(1) ? market.snapshot().account : undefined,
  async sign(message: string, room: string, id: string) {
    const wallet = injected();
    const account = this.account();
    if (!wallet || !account || typeof message !== 'string') throw Error();
    const [title, chain, contract, payload, ...extra] = message.split('\n');
    if (title !== 'MONARUSH | Vehicle access' || chain !== 'Monad Testnet 10143' ||
        contract !== address.toLowerCase() || extra.length) throw Error();
    const {expiresAt, nonce} = JSON.parse(payload);
    if (!Number.isSafeInteger(expiresAt) || !/^[a-f0-9]{48}$/.test(nonce) ||
        payload !== JSON.stringify({room, playerId:id, address:account,
          modelKey:'linea', vehicleId:1, expiresAt, nonce})) throw Error();
    const hex = Array.from(new TextEncoder().encode(message), b=>b.toString(16).padStart(2,'0')).join('');
    return wallet.request({method:'personal_sign',params:[`0x${hex}`, account as `0x${string}`]});
  },
};
