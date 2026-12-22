import { seats } from '../../../server/limits.mjs';
import { planFor } from '../strategy/model';
import { standings } from '../ui/presentation';
import { Icon } from '../ui/Graphics';
import { useSyncExternalStore, useEffect, useState } from 'react';
import type { Network } from '../network';
import type { Plan } from '../adapter';
import { Choices } from './Planner';
import { TrackShape } from './TrackEditor';
import { kilometres } from '../savedTrack';
import { Race, type Scene } from './Race';

function Transactions({ link }: { link: Network }) {
  return (
    <>
      {Object.entries(link.read().transactions ?? {}).map(([hash, name]) => (
        <a
          key={hash}
          className="transaction"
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
  const { title, winner, cancelled } = standings(
    results ?? [],
    link.id,
    state.reason,
  );
  const winningTime = winner?.elapsedMs;
  return (
    <div className="rush" lang="tr">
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
        <main className="cover results">
          <section className="panel">
            <small>
              {link.label} · {room.room} ·{' '}
              {state.reason === 'timeout'
                ? 'Süre doldu'
                : cancelled
                  ? 'İptal'
                  : 'Finiş'}
            </small>
            <h2>
              <Icon
                name={winner?.playerId === link.id ? 'trophy' : 'flag'}
                size={40}
              />
              {title}
            </h2>
            <ol className="rushStandings" aria-label="Yarış sonuçları">
              {results.map((r, i) => (
                <li
                  data-winner={winner === r}
                  key={r.playerId}
                  aria-current={r.playerId === link.id || undefined}
                >
                  <strong>
                    {r.dnf || cancelled || r.elapsedMs == null ? '—' : i + 1}
                  </strong>
                  <span>
                    {link.names.get(r.playerId) || 'Yarışçı'}
                    {r.playerId === link.id && ' (sen)'}
                  </span>
                  <div>
                    {r.dnf || r.elapsedMs == null ? (
                      cancelled ? (
                        '—'
                      ) : (
                        'DNF · Bitiremedi'
                      )
                    ) : (
                      <>
                        {(r.elapsedMs / 1000).toFixed(3)} sn
                        <small>
                          {winner === r
                            ? 'Kazanan'
                            : winningTime != null &&
                              '+' +
                                ((r.elapsedMs - winningTime) / 1000).toFixed(
                                  3,
                                ) +
                                ' sn'}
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
        <main
          className={
            lobby?.phase === 'lobby'
              ? 'cover lobbyCover mkr-cover'
              : 'cover lobbyCover'
          }
        >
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
  const [plan, setPlan] = useState<Plan>(() => planFor());
  const [clock, tick] = useState(() => ({
    phase: lobby.phase,
    now: Date.now(),
  }));
  const now = clock.now;
  const [copied, copy] = useState(false);
  const { flags, busy, waitingUntil, verifying, error, pollError } =
    link.read();
  const timed = lobby.phase !== 'lobby' || !!waitingUntil;
  useEffect(() => {
    if (!timed) return;
    const update = () => tick({ phase: lobby.phase, now: Date.now() });
    const timer = setInterval(update, 200);
    const initial = setTimeout(update, 0);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [timed, lobby.phase]);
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
    lobby: 'Blind Garage',
    commit: 'Commit · Seçimini kilitle',
    reveal: 'Reveal · Seçimini açıkla',
    resolving: verifying ? 'Pist doğrulaması' : 'Resolve · Pisti belirle',
    countdown: 'Geri sayım',
    racing: 'Yarış',
    finished: 'Bitiş',
  }[phase];
  const step =
    phase === 'lobby'
      ? me?.wallet
        ? 2
        : 1
      : phase === 'commit'
        ? 3
        : phase === 'reveal'
          ? 4
          : 5;
  const ready = players.every((p) => p.ready);
  const owner = players.find(
    (p) =>
      p.id === link.id ||
      link.client.getSnapshot().peers.some((peer) => peer.id === p.id),
  );
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => copy(false), 2200);
    return () => clearTimeout(id);
  }, [copied]);
  return (
    <>
      <aside className="panel roster">
        <small>
          <i className="stripes" /> {chain ? link.label : 'Hızlı yarış'} ·{' '}
          <b>Bağlı</b>
        </small>
        <div className="roomCode">
          <small>Oda kodu</small>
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
            <Icon name={copied ? 'check' : 'copy'} size={17} />
            <span aria-live="polite">
              {copied ? 'Kopyalandı' : 'Kodu kopyala'}
            </span>
          </button>
        </div>
        {link.course.custom && (
          <div className="trackPick">
            <TrackShape path={link.course.path} />
            <div>
              <small>Pist · {kilometres(link.course.length)}</small>
              <b>{link.course.name}</b>
            </div>
          </div>
        )}
        <h3>
          Yarışçılar <b>{link.count}/{seats[link.mode]}</b>
        </h3>
        {players.map((p) => {
          const name = link.names.get(p.id) || 'Yarışçı';
          return (
            <div className="pilot" key={p.id}>
              <i>{Array.from(name)[0]?.toLocaleUpperCase('tr')}</i>
              <div>
                {name}
                {p.id === link.id ? ' (sen)' : ''}
                {owner === p && <small>Oda sahibi</small>}
              </div>
              <span className={p.ready && !p.dnf ? 'ready' : ''}>
                {p.dnf
                  ? 'DNF'
                  : chain && p.revealed
                    ? 'Reveal ✓'
                    : chain && p.committed
                      ? 'Commit ✓'
                      : chain && (phase === 'commit' || phase === 'reveal')
                        ? 'Commit bekliyor'
                        : p.ready
                          ? 'Hazır'
                          : 'Bekliyor'}
              </span>
            </div>
          );
        })}
        <p role="status">
          {phase === 'lobby'
            ? link.count < 2
              ? 'Başlamak için oda kodunu bir arkadaşınla paylaş.'
              : !ready
                ? 'Tüm oyuncular seçimlerini kilitlemeli.'
                : link.host
                  ? 'Herkes hazır. Yarışı başlatabilirsin.'
                  : 'Oda sahibinin başlatması bekleniyor…'
            : null}
        </p>
        {chain && (
          <>
            <ol className="chainSteps" aria-label="Monad Testnet aşamaları">
              {[
                'Cüzdan bağlantısı',
                'Tur oluşturma',
                'Commit',
                'Reveal',
                'Resolve',
                'Pist doğrulaması',
              ].map((name, i) => (
                <li
                  key={name}
                  aria-current={step === i + 1 ? 'step' : undefined}
                >
                  {i + 1} · {name}
                </li>
              ))}
            </ol>
            {me?.wallet && <small>Cüzdan ✓ {me.wallet.slice(0, 8)}…</small>}
            <Transactions link={link} />
          </>
        )}
        {!chain && <small>Çevrimiçi · Yerel simülasyon</small>}
      </aside>
      <div className="panel setup">
        <h2>{phase === 'lobby' || chain ? title : 'Pist hazırlanıyor'}</h2>
        {phase !== 'lobby' && phase === clock.phase && (
          <strong className="deadline">{left} sn</strong>
        )}
        {error && <p role="alert">{error}</p>}
        {chain && (
          <>
            {phase !== 'lobby' && (
              <p>
                {verifying
                  ? 'Pist verileri kontrol ediliyor…'
                  : phase === 'commit'
                    ? 'Gizli seçimler kilitleniyor…'
                    : phase === 'reveal'
                      ? 'Seçimler açılıyor…'
                      : 'Pist hesaplanıyor…'}
              </p>
            )}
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
            <fieldset className="plan" disabled={locked}>
              <Choices
                course={link.course}
                name={link.names.get(link.id) || 'Yarışçı'}
                locked={locked}
                plan={plan}
                setPlan={setPlan}
              />
              {(!link.host || !locked) && (
                <button
                  className="hot"
                  disabled={!me || (chain && !me.wallet)}
                  onClick={() => link.prepare(true, plan)}
                >
                  <Icon name={locked ? 'check' : 'lock'} />
                  {locked ? 'Kilitlendi' : 'Seçimleri kilitle'}
                </button>
              )}
            </fieldset>
            {link.host && locked && (
              <button
                className="hot"
                disabled={disabled || link.count < 2 || !ready}
                onClick={link.lock}
              >
                {chain
                  ? submitted
                    ? 'createRound makbuzunu tekrar doğrula'
                    : 'Tur oluştur · createRound işlemini cüzdanda onayla'
                  : 'Yarışı başlat'}
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
