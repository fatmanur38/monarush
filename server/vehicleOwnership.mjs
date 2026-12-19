import { randomBytes } from 'node:crypto';
import {
  abi,
  publicRpc,
  validAddress,
  verifyMessage,
  checkContract,
} from '../contracts/vehicles/chain.mjs';
import { catalog, freeModel } from '../src/market/vehicles/catalog.ts';

// One record per live socket. The server supplies the room and player ID.
export function createVehicleOwnership({
  contract = process.env.VEHICLE_GARAGE_CONTRACT?.trim(),
  client = publicRpc(),
  now = Date.now,
} = {}) {
  const sessions = new WeakMap();
  function challenge(socket, { room, playerId, address, modelKey }) {
    const model = catalog.find((entry) => entry.modelKey === modelKey);
    if (
      model?.access !== 'contract' ||
      !validAddress(address) ||
      !validAddress(contract) ||
      !room ||
      !playerId
    )
      throw Error('Geçersiz araç, oturum veya garaj adresi.');
    const expiresAt = now() + 60000;
    const message = [
      'MONARUSH | Vehicle access',
      'Monad Testnet 10143',
      contract.toLowerCase(),
      JSON.stringify({
        room,
        playerId,
        address: address.toLowerCase(),
        modelKey,
        vehicleId: model.vehicleId,
        expiresAt,
        nonce: randomBytes(24).toString('hex'),
      }),
    ].join('\n');
    sessions.set(socket, {
      message,
      address,
      model,
      expiresAt,
      used: false,
      verified: false,
    });
    return { type: 'vehicle:challenge', message, expiresAt };
  }
  async function prove(socket, signature) {
    const record = sessions.get(socket);
    if (!record || record.used || record.expiresAt <= now()) return false;
    record.used = true;
    const { address, message, model } = record;
    try {
      if (
        typeof signature !== 'string' ||
        !/^0x[0-9a-f]{130}$/i.test(signature) ||
        !(await verifyMessage({ address, message, signature }))
      )
        return false;
      await checkContract(client, contract);
      const owned = await client.readContract({
        address: contract,
        abi,
        functionName: 'ownsVehicle',
        args: [address, BigInt(model.vehicleId)],
      });
      if (
        owned !== true ||
        sessions.get(socket) !== record ||
        now() >= record.expiresAt
      )
        return false;
      record.verified = true;
      return true;
    } catch {
      return false;
    }
  }
  function canUse(socket, modelKey) {
    if (freeModel(modelKey)) return true;
    const record = sessions.get(socket);
    return !!record?.verified && record.model.modelKey === modelKey;
  }
  return {
    challenge,
    prove,
    canUse,
    clear: (socket) => sessions.delete(socket),
  };
}
