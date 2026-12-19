import {
  garageChain,
  validAddress,
  type Provider,
} from '../../contracts/vehicles/chain.mjs';
import { catalog, freeVehicle } from '../market/vehicles/catalog.ts';

export const address =
  import.meta.env?.VITE_VEHICLE_GARAGE_CONTRACT?.trim() ?? '';
export const configured = validAddress(address);

type Quote = { price: bigint; owned: boolean };
type State = {
  account?: string;
  quotes: Partial<Record<number, Quote>>;
  busy: boolean;
  message: string;
  hash?: string;
  pending?: number;
};
type Purchase = { hash: string; id: number; price: bigint };
class Notice extends Error {}
class IdentityError extends Notice {}
const errorMessage = (e: unknown) => {
  if (e instanceof Notice) return e.message;
  if (
    (e instanceof Error && /reject|denied/i.test(e.name + e.message)) ||
    (e as { code?: number })?.code === 4001
  )
    return 'Cüzdan isteği reddedildi. Tekrar deneyebilirsin.';
  return 'RPC veya kontrat doğrulaması başarısız. Bağlantını ve test MON bakiyeni kontrol et.';
};
export function createGarage(contract: string, chainFactory = garageChain) {
  const listeners = new Set<() => void>();
  const pending = new Map<string, Purchase>();
  let state: State = {
    quotes: {},
    busy: false,
    message: validAddress(contract)
      ? 'Satın almak veya sahipliği doğrulamak için cüzdanını bağla.'
      : 'Kontrat yapılandırılmadı. Satın alma kapalı.',
  };
  let signing = false;
  let version = 0;
  let provider: Provider | undefined;
  let fallback: (() => void) | undefined;
  function update(patch: Partial<State>) {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  }
  function reset() {
    version++;
    update({
      account: undefined,
      quotes: {},
      hash: undefined,
      pending: undefined,
      busy: false,
      message: 'Cüzdan veya ağ değişti. Yeniden bağlan.',
    });
    fallback?.();
    fallback = undefined;
  }
  function watch(next: Provider) {
    if (provider === next) return;
    for (const event of [
      'accountsChanged',
      'chainChanged',
      'disconnect',
    ] as const) {
      provider?.removeListener(event, reset);
      next.on(event, reset);
    }
    provider = next;
  }
  async function identity(wallet: Provider, account: string) {
    if (Number(await wallet.request({ method: 'eth_chainId' })) !== 10143)
      throw new IdentityError(
        'Monad Testnet (10143) ağına geç ve yeniden bağlan.',
      );
    const [active] = await wallet.request({ method: 'eth_accounts' });
    if (!active || active.toLowerCase() !== account)
      throw new IdentityError('Hesap değişti. Yeniden bağlan.');
  }
  async function run(wallet?: Provider, id?: number) {
    if (signing || state.busy || !validAddress(contract)) return;
    if (!wallet) {
      update({ message: 'Tarayıcı cüzdanı bulunamadı.' });
      return;
    }
    const current = ++version;
    function guard() {
      if (current !== version) throw new Notice('Cüzdan değişti.');
    }
    update({ busy: true, message: 'Cüzdan ve kontrat kontrol ediliyor…' });
    try {
      const [selected] = await wallet.request({
        method: id === undefined ? 'eth_requestAccounts' : 'eth_accounts',
      });
      if (!validAddress(selected))
        throw new IdentityError('Cüzdan hesabını bağla.');
      guard();
      watch(wallet);
      const account = selected.toLowerCase();
      await identity(wallet, account);
      guard();
      if (state.account && state.account !== account) {
        reset();
        return;
      }
      const chain = chainFactory(contract, wallet);
      await chain.check();
      const quotes: State['quotes'] = {};
      for (const item of catalog) {
        if (item.access === 'free') continue;
        const key = BigInt(item.vehicleId);
        const [price, owned] = await Promise.all([
          chain.price(key),
          chain.owns(account, key),
        ]);
        if (price <= 0n) throw new Notice('Geçersiz araç fiyatı.');
        quotes[item.vehicleId] = { price, owned };
      }
      guard();
      let tx = pending.get(account);
      const previous = id === undefined ? undefined : state.quotes[id];
      update({
        account,
        quotes,
        pending: tx?.id,
        hash: tx?.hash ?? state.hash,
      });
      if (!tx && id !== undefined) {
        const quote = quotes[id];
        if (!quote || !previous || quote.price !== previous.price)
          throw new Notice('Fiyatı kontrol edip tekrar onayla.');
        if (quote.owned) {
          update({ message: 'Araç zaten senin.' });
          return;
        }
        const send = await chain.prepare(account, BigInt(id), quote.price);
        await identity(wallet, account);
        guard();
        update({
          message: 'Araç ödemesini cüzdanında onayla.',
          hash: undefined,
        });
        signing = true;
        const hash = await send().finally(() => {
          signing = false;
        });
        if (!/^0x[a-f0-9]{64}$/i.test(hash))
          throw new Notice(
            'İşlem kimliği doğrulanamadı. Cüzdan geçmişini kontrol et.',
          );
        tx = { hash, id, price: quote.price };
        pending.set(account, tx);
        guard();
      }
      if (tx) {
        const { hash, id: vehicle, price } = tx;
        update({
          hash,
          pending: vehicle,
          message: 'İşlem ve satın alma kaydı doğrulanıyor…',
          quotes: { ...quotes, [vehicle]: { price, owned: false } },
        });
        const result = await chain.receipt(
          hash,
          account,
          BigInt(vehicle),
          price,
        );
        guard();
        if (result !== 'confirmed') {
          pending.delete(account);
          update({ pending: undefined });
          throw new Notice(
            result === 'reverted'
              ? 'İşlem başarısız oldu. Yeniden deneyebilirsin.'
              : 'İşlem kayıtları araçla eşleşmedi. Sahipliği yeniden sorgula.',
          );
        }
        if (!(await chain.owns(account, BigInt(vehicle))))
          throw new Notice(
            'Sahiplik henüz okunamadı. İşlemi tekrar kontrol et.',
          );
        await identity(wallet, account);
        guard();
        pending.delete(account);
        update({
          pending: undefined,
          quotes: { ...quotes, [vehicle]: { price, owned: true } },
          message: 'Satın alma doğrulandı. Aracı seçebilirsin.',
        });
      } else
        update({ message: 'Sahiplik Monad Testnet üzerinden doğrulandı.' });
    } catch (e) {
      if (version === current) {
        const message = errorMessage(e);
        if (e instanceof IdentityError) reset();
        update({ message });
      }
    } finally {
      if (version === current) update({ busy: false });
    }
  }
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    snapshot: () => state,
    canUse: (id: number) => freeVehicle(id) || state.quotes[id]?.owned === true,
    select(id: number, onReset: () => void) {
      if (!freeVehicle(id) && !state.quotes[id]?.owned) return false;
      fallback = freeVehicle(id) ? undefined : onReset;
      return true;
    },
    connect: (wallet?: Provider) => run(wallet),
    buy: (id: number) => run(provider, id),
  };
}
export const market = createGarage(address);
export function injected() {
  return (window as Window & { ethereum?: Provider }).ethereum;
}
