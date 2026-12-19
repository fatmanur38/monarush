import { useSyncExternalStore, useEffect, useState } from 'react';
import type { Network } from '../network';
import type { Plan } from '../adapter';
import { Choices } from './Planner';
import { Race, type Scene } from './Race';

export function NetworkRoom({
  link,
  scene,
  exit,
}: {
  link: Network;
  scene: Scene;
  exit: () => void;
}) {
  const state = useSyncExternalStore(link.subscribe, link.read);
  const room = useSyncExternalStore(
    link.client.subscribe,
    link.client.getSnapshot,
  );
  const { lobby, layout, results } = state;
  return (
    <div className="rush">
      {room.status !== 'online' ? (
        <main className="cover">
          <section className="panel" role="status">
            {room.error || 'Bağlanıyor…'}
          </section>
        </main>
      ) : results ? (
        <main className="cover">
          <section className="panel">
            <small>
              {link.label} · {room.room}
            </small>
            <h2>
              {state.reason === 'cancelled'
                ? 'Yarış iptal edildi'
                : state.reason === 'timeout'
                  ? 'Süre doldu'
                  : 'FİNİŞ'}
            </h2>
            {results.map((r, i) => (
              <b key={r.playerId}>
                {i + 1}. {link.names.get(r.playerId)} ·{' '}
                {r.dnf ? 'DNF' : (r.elapsedMs! / 1000).toFixed(2) + ' s'}
              </b>
            ))}
            {link.host ? (
              <button className="hot" onClick={() => link.send('rematch')}>
                Rövanş
              </button>
            ) : (
              'Oda sahibi bekleniyor'
            )}
          </section>
        </main>
      ) : layout ? (
        <Race
          scene={scene}
          layout={layout}
          link={link}
          retry={() => link.send('rematch')}
        />
      ) : (
        <main className="cover">
          <section>
            {lobby ? (
              <LobbyView key={lobby.roundId} link={link} room={room.room} />
            ) : (
              state.error || 'Lobi bekleniyor…'
            )}
          </section>
        </main>
      )}
      <button className="exit" onClick={exit}>
        Odadan ayrıl
      </button>
    </div>
  );
}

function LobbyView({ link, room }: { link: Network; room: string }) {
  const lobby = link.lobby!;
  const [plan, setPlan] = useState<Plan>({
    trapType: 1,
    primarySlot: 5,
    fallbackSlot: 10,
  });
  const [now, tick] = useState(Date.now);
  const [copied, copy] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  const { flags, busy, tx, verifying, error } = link.read();
  const chain = link.mode === 'testnet';
  useEffect(() => {
    if (!chain) return;
    const timer = setInterval(() => void link.poll(), 1250);
    return () => clearInterval(timer);
  }, [chain, link]);
  const players = lobby.players.map((p) => ({
    ...p,
    committed: flags?.find((q) => q.id === p.id)?.committed ?? p.committed,
    revealed: flags?.find((q) => q.id === p.id)?.revealed ?? p.revealed,
  }));
  const me = players.find((p) => p.id === link.id);
  const locked = !!me?.ready || lobby.phase !== 'lobby';
  const left = Math.max(0, Math.ceil((link.deadline - now) / 1000));
  return (
    <div className="panel">
      <small>
        {link.label} · Bağlı · {link.count}/4
      </small>
      <div className="pair">
        <h2>{room}</h2>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(room);
              copy(true);
            } catch {
              window.prompt('Oda kodu', room);
            }
          }}
        >
          {copied ? 'Kopyalandı' : 'Kodu kopyala'}
        </button>
      </div>
      <strong>
        {lobby.phase === 'lobby'
          ? 'Gizli sabotaj'
          : lobby.phase + ' · ' + left + ' sn'}
      </strong>
      {players.map((p, i) => (
        <div key={p.id}>
          {link.names.get(p.id)} {i === 0 ? '· Oda sahibi' : ''} ·{' '}
          {p.dnf
            ? 'DNF'
            : p.revealed
              ? 'Reveal ✓'
              : p.committed
                ? 'Commit ✓'
                : p.ready
                  ? 'Hazır'
                  : 'Bekleniyor'}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      {chain && (
        <>
          <small>Commit 20 sn · Reveal 10 sn</small>
          {tx && (
            <a
              style={{ color: 'white' }}
              href={'https://testnet.monadscan.com/tx/' + tx}
              target="_blank"
              rel="noreferrer"
            >
              İşlem · {tx.slice(0, 12)}…
            </a>
          )}
          {busy && (
            <strong>
              {verifying
                ? 'Yerleşim doğrulanıyor…'
                : 'Cüzdan onayı veya makbuz bekleniyor…'}
            </strong>
          )}
          {lobby.phase === 'lobby' && !me?.wallet && (
            <button disabled={busy} onClick={link.action}>
              Cüzdan bağla ve imzala
            </button>
          )}
          {me?.wallet && <small>Cüzdan ✓ {me.wallet.slice(0, 8)}…</small>}
          {verifying
            ? error && (
                <button disabled={busy} onClick={link.action}>
                  Yerleşimi tekrar doğrula
                </button>
              )
            : ((lobby.phase === 'commit' && !me?.committed) ||
                (lobby.phase === 'reveal' && me?.committed && !me.revealed) ||
                lobby.phase === 'resolving') && (
                <button
                  className="hot"
                  disabled={busy || !left}
                  onClick={link.action}
                >
                  {lobby.phase === 'resolving' ? 'Resolve' : lobby.phase} ·
                  Cüzdanda onayla
                </button>
              )}
        </>
      )}
      {lobby.phase === 'lobby' && (
        <>
          <fieldset className="panel" disabled={locked}>
            <Choices plan={plan} setPlan={setPlan} />
            <button
              className="hot"
              disabled={!me || (chain && !me.wallet)}
              onClick={() => link.prepare(true, plan)}
            >
              {locked ? 'Kilitlendi' : 'Seçimleri kilitle ve hazır ol'}
            </button>
          </fieldset>
          {link.host && (
            <button
              className="hot"
              disabled={
                busy || link.count < 2 || !lobby.players.every((p) => p.ready)
              }
              onClick={link.lock}
            >
              {chain ? 'createRound · Cüzdanda onayla' : 'Yarışı kilitle'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
