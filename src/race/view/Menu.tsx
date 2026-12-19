import { Network } from '../network';
import { NetworkRoom } from './NetworkRoom';
import { Race, type Scene } from './Race';
import { Planner } from './Planner';
import { localAdapter } from '../local';
import type { Adapter, Connect, Layout } from '../adapter';
import { useEffect } from 'react';
import { useState, useSyncExternalStore } from 'react';
import type { RoomClient } from '../../lib/multiplayer';
import './race.css';

export function Menu({
  garage,carName,
  scene,
  connect = localAdapter,
  room,
  free,
  sound,
  toggle,
  ready,
}: {
  garage:()=>void;carName:string;
  scene?: Scene;
  connect?: Connect;
  room: RoomClient;
  free: () => void;
  sound: boolean;
  toggle: () => void;
  ready: boolean;
}) {
  const state = useSyncExternalStore(room.subscribe, room.getSnapshot);
  const [name, setName] = useState(sessionStorage.driver || '');
  const [code, setCode] = useState('');

  const [settings, setSettings] = useState(false);
  const [mode, setMode] = useState<'local' | 'testnet'>('local');
  const missing = mode === 'testnet' && !import.meta.env.VITE_MONAD_CONTRACT;
  const [network, setNetwork] = useState<Network>();
  useEffect(() => () => network?.close(), [network]);
  function enter(create: boolean) {
    const next = new Network(room, mode, name.trim());
    setNetwork(next);
    if (create) room.create(name, next.mode);
    else room.join(name, code, next.mode);
  }
  const disabled =
    missing ||
    !scene ||
    !ready ||
    !name.trim() ||
    state.status === 'connecting';
  const [link, setLink] = useState<Adapter>();
  const [layout, start] = useState<Layout>();
  useEffect(() => () => link?.close(), [link]);
  useEffect(() => {
    if (
      !scene ||
      network ||
      link ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const { map, bike } = scene;
    map.easeTo({
      bearing: (bike.state.heading * 180) / Math.PI + 16,
      duration: 18000,
    });
    return () => {
      if (map.style) map.stop();
    };
  }, [scene, link, network]);
  if (network && scene)
    return (
      <NetworkRoom
        link={network}
        retry={() => enter(!state.room)}
        scene={scene}
        exit={() => {
          network.close();
          room.leave();
          setNetwork(undefined);
        }}
      />
    );
  if (link)
    return (
      <div className="rush">
        {link.peer && !state.peers.some((p) => p.id === link.peer) ? (
          <main className="cover">
            <section className="panel">
              Rakip bağlantısı kesildi. Menüden yeniden katıl.
            </section>
          </main>
        ) : layout && scene ? (
          <Race
            layout={layout}
            scene={scene}
            link={link}
            retry={() => {
              setLink(connect(state.room, link.id, link.peer));
              start(undefined);
            }}
          />
        ) : (
          <Planner
            link={link}
            peerName={state.peers[0]?.name || 'Rakip'}
            start={start}
          />
        )}
        <button
          className="exit"
          onClick={() => {
            setLink(undefined);
            start(undefined);
          }}
        >
          Menü
        </button>
      </div>
    );
  return (
    <main className="rush cover">
      <section>
        <small>▰ ▰ ▰ KAYSERİ / 01</small>
        <h1>
          MONA<i>RUSH</i>
        </h1>
        <h3>Every Street Is a Racetrack</h3>
        <div className="panel">
          <label>
            Yarış modu
            <select
              value={mode}
              onChange={(e) =>
                setMode(e.target.value === 'testnet' ? 'testnet' : 'local')
              }
            >
              <option value="local">YEREL SİMÜLASYON</option>
              <option value="testnet">Monad Testnet</option>
            </select>
          </label>
          {missing && (
            <p role="alert">
              Monad Testnet yapılandırılmadı. Kontrat adresi eksik.
            </p>
          )}
          <label>
            Oyuncu adı
            <input
              maxLength={24}
              placeholder="Pilot adını yaz"
              value={name}
              onChange={(e) => {
                sessionStorage.driver = e.target.value;
                setName(e.target.value);
              }}
            />
          </label>
          <button
            className="hot"
            disabled={disabled}
            onClick={() => enter(true)}
          >
            {ready ? 'Oda oluştur  ↗' : 'Kayseri yükleniyor…'}
          </button>
          <div className="pair">
            <input
              aria-label="Oda kodu"
              placeholder="Oda kodu"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button
              disabled={disabled || code.length !== 8}
              onClick={() => enter(false)}
            >
              Odaya katıl
            </button>
          </div>
          {state.error && <p role="alert">{state.error}</p>}
          <button
            className="hot"
            disabled={!scene || !ready}
            onClick={() =>
              setLink(
                connect(
                  state.room,
                  state.id || 'solo',
                  state.peers[0]?.id || '',
                ),
              )
            }
          >
            Tek kişilik yarış
          </button>
          <button onClick={garage}>Garaj · {carName}</button>
          <button onClick={free}>Serbest sürüş →</button>
          <div className="pair">
            <button onClick={() => setSettings(!settings)}>Ayarlar</button>
            <button onClick={toggle}>Ses {sound ? 'açık' : 'kapalı'}</button>
          </div>
          {settings && (
            <>
              <label>
                Motor sesi{' '}
                <input type="checkbox" checked={sound} onChange={toggle} />
              </label>
              <p>WASD sürüş · Space drift · Q/E bakış · V kamera · H korna · L selektör</p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
