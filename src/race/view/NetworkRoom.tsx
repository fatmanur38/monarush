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
  const me = lobby.players.find((p) => p.id === link.id);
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
      {lobby.players.map((p, i) => (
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
      {link.read().error && <p role="alert">{link.read().error}</p>}
      {lobby.phase === 'lobby' && (
        <>
          <fieldset className="panel" disabled={locked}>
            <Choices plan={plan} setPlan={setPlan} />
            <button
              className="hot"
              disabled={!me}
              onClick={() => link.prepare(true, plan)}
            >
              {locked ? 'Kilitlendi' : 'Seçimleri kilitle ve hazır ol'}
            </button>
          </fieldset>
          {link.host && (
            <button
              className="hot"
              disabled={link.count < 2 || !lobby.players.every((p) => p.ready)}
              onClick={link.lock}
            >
              Yarışı kilitle
            </button>
          )}
        </>
      )}
    </div>
  );
}
