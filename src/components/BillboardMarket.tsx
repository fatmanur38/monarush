import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { active, connectMarket, feed } from '../market/billboards/feed';
import { artwork, creatives, zones } from '../market/billboards/catalog';
import '../market/billboards/billboards.css';

type Payment = {
  hash: string;
  account: string;
  id: number;
  creative: number;
  price: bigint;
};
const mon = (wei: bigint) =>
  (Number(wei) / 1e18).toLocaleString('tr-TR', { maximumFractionDigits: 6 }) +
  ' MON';
const remaining = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
const wallet = () => (window as Window & { ethereum?: unknown }).ethereum;

export function BillboardMarket({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { rows, status, now } = useSyncExternalStore(feed.subscribe, feed.get);
  const [index, select] = useState(0);
  const [creative, choose] = useState(1);
  const [account, setAccount] = useState('');
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState<Payment>();
  const [verified, confirm] = useState(false);
  const [error, setError] = useState('');
  const zone = zones[index],
    row = rows[index];
  const occupied = active(row, now);
  const pending = payment && !verified;
  const ready = status === 'ready';
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function reset() {
    if (!pending) {
      setPayment(undefined);
      confirm(false);
    }
    setError('');
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    let submitted = !!pending;
    try {
      const api = await connectMarket();
      if (payment && !verified) {
        await api.verify(
          payment.hash,
          payment.account,
          payment.id,
          payment.creative,
          payment.price,
        );
      } else if (!account) {
        setAccount(await api.connect(wallet()));
        return;
      } else {
        if (!row || occupied) return;
        reset();
        await api.rent(
          wallet(),
          account,
          zone.id,
          creative,
          row.price,
          (hash) => {
            submitted = true;
            setPayment({
              hash,
              account,
              id: zone.id,
              creative,
              price: row.price,
            });
          },
        );
      }
      confirm(true);
      await feed.refresh();
    } catch {
      if (!submitted) setAccount('');
      setError(
        submitted
          ? 'Makbuz henüz doğrulanamadı. Explorer kaydını kontrol et.'
          : 'İşlem tamamlanamadı. Hesabını ve Monad Testnet bağlantını kontrol et.',
      );
      void feed.refresh();
    } finally {
      setBusy(false);
    }
  }
  const info = {
    offline: 'Önizleme · Kontrat bağlı değil',
    loading: 'Zincir okunuyor…',
    error: 'RPC erişilemiyor · Otomatik yeniden denenecek',
    ready: account
      ? account.slice(0, 6) + '…' + account.slice(-4)
      : 'Cüzdan bağlı değil',
  }[status];
  return (
    <dialog
      ref={dialog}
      className="bbMarket"
      lang="tr"
      aria-labelledby="bbTitle"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <header>
        <div>
          <small>MONARUSH  /  MONAD TESTNET</small>
          <h1 id="bbTitle">
            ADVERTISE IN <em>MONARUSH</em>
          </h1>
          <p>Markanı Kayseri sokaklarına taşı.</p>
        </div>
        <button aria-label="Kapat" onClick={onClose}>
          ×
        </button>
      </header>
      <div className="bbGrid">
        <section>
          <h2>01 Reklam alanı</h2>
          {zones.map((z, i) => {
            const lease = active(rows[i], now);
            return (
              <button
                key={z.id}
                className="bbZone"
                disabled={busy || !!pending}
                aria-pressed={index === i}
                onClick={() => {
                  select(i);
                  reset();
                }}
              >
                <img src={artwork(lease?.creativeId ?? z.fallback)} alt="" />
                <span>
                  <strong lang="en">{z.name}</strong>
                  <b>{mon(rows[i]?.price ?? z.price)} · 24 sa</b>
                  <span className={lease ? 'bbTaken' : ''}>
                    {lease
                      ? 'Aktif · ' + remaining(lease.endTime - now)
                      : ready
                        ? 'Müsait'
                        : 'Durum bilinmiyor'}
                  </span>
                </span>
              </button>
            );
          })}
          <p className="bbNote">
            Cumhuriyet Meydanı · Kayseri
            <br />
            Görseller örnek çalışmalardır. Kiralama yalnızca test MON ile
            yapılır.
          </p>
        </section>
        <section>
          <h2>
            02 Görsel seç{' '}
            <span>{creatives.find((c) => c.id === creative)?.name}</span>
          </h2>
          <div className="bbPreview">
            <img src={artwork(creative)} alt="Seçilen reklamın önizlemesi" />
          </div>
          <div className="bbStrip">
            {creatives.map((c) => (
              <button
                key={c.id}
                aria-pressed={creative === c.id}
                disabled={busy || !!pending}
                onClick={() => {
                  choose(c.id);
                  reset();
                }}
              >
                <img src={artwork(c.id)} alt={c.name} />
              </button>
            ))}
          </div>
        </section>
      </div>
      <footer>
        <div aria-live="polite">
          <strong>
            {zone.name} · {mon(row?.price ?? zone.price)} / 24 saat
          </strong>
          <p>{verified && occupied ? 'Kiralama zincirde doğrulandı' : error || info}</p>
          {payment && (
            <a
              target="_blank"
              rel="noreferrer"
              href={'https://testnet.monadscan.com/tx/' + payment.hash}
            >
              İşlemi Monadscan’de aç ↗
            </a>
          )}
        </div>
        <button
          className="bbPay"
          onClick={submit}
          disabled={busy || (!pending && (!ready || !!occupied))}
        >
          {busy
            ? 'Kontrol ediliyor…'
            : pending
              ? 'Makbuzu tekrar doğrula'
              : occupied
                ? 'Alan kiralandı'
                : !account
                  ? 'Cüzdan bağla'
                  : 'Kirala · ' + mon(row?.price ?? zone.price)}
        </button>
      </footer>
    </dialog>
  );
}
export default BillboardMarket;
