import { useSyncExternalStore, useEffect, useState } from 'react';
import type { Network } from '../network';
import type { Plan } from '../adapter';
import { Choices } from './Planner';
import { Race, type Scene } from './Race';

function Transactions({ link }: { link: Network }) {
  return (
    <>
      {Object.entries(link.read().transactions ?? {}).map(([hash, name]) => (
        <a
          key={hash}
          style={{ color: 'white' }}
          title={hash}
          href={'https://testnet.monadscan.com/tx/' + hash}
          target="_blank"
          rel="noreferrer"
        >
          {name} · {hash.slice(0, 10)}…{hash.slice(-6)} ↗
        </a>
      ))}
    </>
  );
}

export function NetworkRoom({
  link,
  scene,
  exit,
  retry,
}: {
  link: Network;
  scene: Scene;
  exit: () => void;
  retry: () => void;
}) {
  const state = useSyncExternalStore(link.subscribe, link.read);
  const room = useSyncExternalStore(
    link.client.subscribe,
    link.client.getSnapshot,
  );
  const { lobby, layout, results } = state;
  const winningTime = results?.[0]?.elapsedMs;
  return (
    <div className="rush">
      {room.status !== 'online' ? (
        <main className="cover">
          <section className="panel" role="status">
            {room.error || room.notice || 'Sunucuya bağlanılıyor…'}
            {room.status === 'error' && !lobby && (
              <button className="hot" onClick={retry}>
                Tekrar dene
              </button>
            )}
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
            <ol className="rushStandings" aria-label="Yarış sonuçları">
              {results.map((r, i) => (
                <li key={r.playerId} aria-current={r.playerId === link.id || undefined}>
                  <strong>{r.dnf ? '—' : i + 1}</strong>
                  <span>
                    {link.names.get(r.playerId) || 'Yarışçı'}
                    {r.playerId === link.id && ' (sen)'}
                  </span>
                  <div>
                    {r.dnf || r.elapsedMs == null ? 'Bitiremedi' : (
                      <>
                        {(r.elapsedMs / 1000).toFixed(3)} sn
                        <small>
                          {i === 0 ? 'Kazanan' : winningTime != null &&
                            '+' + ((r.elapsedMs - winningTime) / 1000).toFixed(3) + ' sn'}
                        </small>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <Transactions link={link} />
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
  const { flags, busy, waitingUntil, verifying, error, pollError } =
    link.read();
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
  const waiting = (waitingUntil ?? 0) > now;
  const disabled = busy || waiting;
  const submitted = !!link.submitted;
  const locked = !!me?.ready || lobby.phase !== 'lobby';
  const left = Math.max(0, Math.ceil((link.deadline - now) / 1000));
  const phase = lobby.phase;
  const hostFirst = phase === 'resolving' && !link.host && left > 50;
  const needsAction =
    (phase === 'commit' && !me?.committed) ||
    (phase === 'reveal' && me?.committed && !me?.revealed);
  const title = {
    lobby: 'Gizli sabotaj',
    commit: 'Commit · Seçimini kilitle',
    reveal: 'Reveal · Seçimini açıkla',
    resolving: verifying ? 'Pist doğrulaması' : 'Resolve · Pisti belirle',
    countdown: 'Geri sayım',
    racing: 'Yarış',
    finished: 'Bitiş',
  }[phase];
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
          : (chain ? title : lobby.phase) + ' · ' + left + ' sn'}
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
          <Transactions link={link} />
          {pollError && !error && <span role="status">{pollError}</span>}
          {disabled && (
            <strong role="status">
              {verifying
                ? 'Yerleşim doğrulanıyor…'
                : waiting
                  ? 'Sunucu doğrulaması bekleniyor…'
                  : submitted
                    ? 'Makbuz kontrol ediliyor…'
                    : 'Cüzdan onayı bekleniyor…'}
            </strong>
          )}
          {phase === 'lobby' && !me?.wallet && (
            <button disabled={disabled} onClick={link.action}>
              Cüzdan bağla ve oda imzasını onayla
            </button>
          )}
          {me?.wallet && <small>Cüzdan ✓ {me.wallet.slice(0, 8)}…</small>}
          {verifying ? (
            error ? (
              <button disabled={disabled} onClick={link.action}>
                Yerleşimi tekrar doğrula
              </button>
            ) : (
              !busy && <span>Diğer oyuncuların doğrulaması bekleniyor…</span>
            )
          ) : phase === 'resolving' ? (
            hostFirst ? (
              <span>Önce oda sahibi Resolve işlemini onaylasın.</span>
            ) : (
              <button
                className="hot"
                disabled={disabled || !left}
                onClick={link.action}
              >
                {submitted
                  ? 'Resolve makbuzunu tekrar doğrula'
                  : link.host
                    ? 'Resolve işlemini cüzdanda onayla'
                    : 'Oda sahibi işlem göndermediyse Resolve onayla'}
              </button>
            )
          ) : needsAction ? (
            submitted ? (
              <span>İşlem gönderildi. Zincir onayı bekleniyor…</span>
            ) : (
              <button
                className="hot"
                disabled={disabled || !left}
                onClick={link.action}
              >
                {phase === 'commit' ? 'Commit' : 'Reveal'} işlemini cüzdanda
                onayla
              </button>
            )
          ) : phase === 'reveal' && !me?.committed ? (
            <span>Commit doğrulaması bekleniyor…</span>
          ) : null}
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
                disabled ||
                link.count < 2 ||
                !lobby.players.every((p) => p.ready)
              }
              onClick={link.lock}
            >
              {chain
                ? submitted
                  ? 'createRound makbuzunu tekrar doğrula'
                  : 'createRound · Cüzdanda onayla'
                : 'Yarışı kilitle'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
