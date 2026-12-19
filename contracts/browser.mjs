import {
  createWalletClient,
  custom,
  getAddress,
  isAddress,
  zeroAddress,
  zeroHash,
} from 'viem';
import { monadTestnet } from 'viem/chains';
import { strategyOf, fields, budget, cost } from '../server/strategy.mjs';
import { adapter, commitmentV2 } from './adapter.mjs';

export async function connectWallet(provider, address, lobby, id) {
  if (!provider) throw Error('Tarayıcı cüzdanı bulunamadı.');
  if (
    !isAddress(address) ||
    getAddress(address) === zeroAddress ||
    getAddress(address) !== getAddress(lobby.contract)
  )
    throw Error('Testnet kontrat adresi eşleşmiyor.');
  if (lobby.rulesVersion !== 2) throw Error('RaceRoomV2 gerekli.');
  const api = adapter(address, undefined, false, 2);
  await api.check();
  const [account] = await provider.request({ method: 'eth_requestAccounts' });
  if (!account) throw Error('No account');
  const wallet = createWalletClient({
    account: getAddress(account),
    chain: monadTestnet,
    transport: custom(provider, { retryCount: 0 }),
  });
  if ((await wallet.getChainId()) !== 10143)
    throw Error('Monad Testnet (10143) seçin.');
  const message = 'MONARUSH ' + lobby.challenge + ' ' + id;
  if (lobby.players.some((p) => p.wallet === getAddress(account)))
    throw Error('Bu cüzdan zaten odada.');
  const signature = await wallet.signMessage({ message });
  const actor = await api.authenticate(message, account, signature);
  let secret, created;
  const write = async (name, args) => {
    const [selected] = await provider.request({ method: 'eth_accounts' });
    if (!selected || getAddress(selected) !== actor)
      throw Error('Cüzdan hesabı değişti.');
    // Persist the hash before any receipt RPC can time out.
    return api.submit(wallet, name, args);
  };
  async function read(l) {
    if (
      !Number.isSafeInteger(l.chainRoundId) ||
      l.chainRoundId < 0 ||
      !l.createdHash
    )
      throw Error('Tur bilgisi eksik.');
    const round = BigInt(l.chainRoundId);
    if (!created) created = await api.receipt(l.createdHash, 'Created');
    if (created.roundId !== round) throw Error('Created turu eşleşmiyor.');
    const r = await api.read(round);
    if (
      r.trackHash !== l.trackHash ||
      r.rulesVersion !== 2 ||
      r.participants.length !== l.players.length ||
      !l.players.every((s, i) => s.wallet === r.participants[i]) ||
      l.players.find((s) => s.id === id)?.wallet !== actor
    )
      throw Error('Pist veya cüzdan sırası eşleşmiyor.');
    return r;
  }
  return {
    proof: { wallet: actor, signature },
    create: (l) => write('createRound', [l.players.map((s) => s.wallet)]),
    async status(l) {
      const r = await read(l);
      if (r.revealedChoices[r.participants.indexOf(actor)].trapType)
        secret = undefined;
      return l.players.map((p, i) => ({
        ...p,
        committed: r.commitments[i] !== zeroHash,
        revealed: !!r.revealedChoices[i].trapType,
      }));
    },
    async act(l, plan) {
      const r = await read(l);
      const round = BigInt(l.chainRoundId);
      if (l.phase === 'commit') {
        secret ??= commitmentV2(
          api.chainId,
          api.address,
          round,
          l.trackHash,
          actor,
          strategyOf(plan),
        );
        return write('commit', [round, secret.digest]);
      }
      if (l.phase === 'reveal') {
        if (
          !secret ||
          r.commitments[r.participants.indexOf(actor)] !== secret.digest
        )
          throw Error('Commit doğrulanamadı.');
        return write('reveal', [round, strategyOf(plan), secret.salt]);
      }
      if (l.phase === 'resolving' && r.status === 1)
        return write('resolve', [round]);
      throw Error('İşlem için geçerli aşama değil.');
    },
    async verify(l, g) {
      const event = await api.receipt(g.txHash, 'Resolved');
      const r = await read(l);
      verifyResolved(event, r, l, g);
    },
  };
}

export function verifyResolved(event, r, l, g) {
  if (
    r.rulesVersion !== (l.rulesVersion ?? 1) ||
    event.roundId !== BigInt(l.chainRoundId) ||
    event.status !== 2 ||
    event.layout.length !== l.players.length ||
    r.status !== 2 ||
    r.resolvedLayout.length !== l.players.length ||
    !l.players.every((p, i) => {
      const { slot, energy } = r.resolvedLayout[i],
        c = r.revealedChoices[i];
      if (r.rulesVersion === 2) {
        const s = r.strategies[i],
          actual = g.strategies?.[p.id];
        if (!c.trapType) {
          if (
            actual !== undefined ||
            r.spent[i] !== 0 ||
            g.mkrBalances?.[p.id] !== 0
          )
            return false;
        } else if (
          !actual ||
          !fields.every((k) => actual[k] === s[k]) ||
          cost(strategyOf({ ...c, strategy: s })) !== r.spent[i] ||
          g.mkrBalances?.[p.id] !== budget - r.spent[i]
        )
          return false;
      }
      const t = g.placements.find((t) => t.playerId === p.id);
      return (
        event.layout[i].slot === slot &&
        event.layout[i].energy === energy &&
        g.balances[p.id] === energy &&
        (slot === 0
          ? !t
          : t?.slotId === slot &&
            t.trapType === c.trapType &&
            slot === (t.primary ? c.primarySlot : c.fallbackSlot))
      );
    })
  )
    throw Error('Resolved yerleşimi eşleşmiyor.');
}
