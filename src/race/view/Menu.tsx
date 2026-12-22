import { BillboardMarket } from '../../components/BillboardMarket';
import { Icon, Wordmark } from '../ui/Graphics';
import { Network } from '../network';
import { NetworkRoom } from './NetworkRoom';
import { Race, type Scene } from './Race';
import { Planner } from './Planner';
import { TrackEditor, TrackShape } from './TrackEditor';
import { kilometres, savedTrack, saveTrack } from '../savedTrack';
import { customCourse, standard } from '../track';
import { localAdapter } from '../local';
import type { Adapter, Connect, Layout } from '../adapter';
import { useEffect } from 'react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { RoomClient } from '../../lib/multiplayer';
import { canFullscreen, needsHomeScreen, toggleFullscreen, useFullscreen } from '../../lib/screen';
import './race.css';

export function Menu({
  garage,
  carName,
  scene,
  connect = localAdapter,
  room,
  free,
  sound,
  toggle,
  ready,
}: {
  garage: () => void;
  carName: string;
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

  const full = useFullscreen();
  const [tip, setTip] = useState(() => needsHomeScreen() && !localStorage.getItem('monarush.installTip'));
  const [ads, setAds] = useState(false);
  const [joining, setJoining] = useState(false);
  const [settings, setSettings] = useState(false);
  const [mode, setMode] = useState<'local' | 'testnet'>('local');
  const [track, setTrack] = useState(savedTrack);
  const [drawing, setDrawing] = useState(false);
  const drawn = useMemo(() => customCourse(track), [track]);
  // The testnet contract knows the standard track only.
  const course = (mode === 'local' && drawn) || standard;
  const missing = mode === 'testnet' && !import.meta.env.VITE_MONAD_CONTRACT;
  const [network, setNetwork] = useState<Network>();
  useEffect(() => () => network?.close(), [network]);
  function enter(create: boolean) {
    const next = new Network(room, mode, name.trim());
    setNetwork(next);
    if (create) room.create(name, next.mode, course.custom ? course : undefined);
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
      <div className="rush" lang="tr">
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
              setLink(connect(state.room, link.id, link.peer, link.course));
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
    <main
      className="rush cover homeScreen"
      lang="tr"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setJoining(false);
          setSettings(false);
        }
      }}
    >
      <section>
        <header className="brand">
          <small>
            <span className="stripes" /> Kayseri <em>/</em> {course.name}
          </small>
          <h1>
            <Wordmark />
          </h1>
          <div className="tagline">Every Street Is a Racetrack.</div>
        </header>
        <form
          className="menuForm"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && (!joining || code.length === 8)) enter(!joining);
          }}
        >
          <label className="driver">
            <Icon name="person" size={19} />
            <span>Oyuncu adı</span>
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
          <div className="pair modes" role="group" aria-label="Yarış modu">
            <button
              type="button"
              aria-pressed={mode === 'local'}
              onClick={() => setMode('local')}
            >
              Hızlı yarış<span>Çevrimiçi · Cüzdansız</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'testnet'}
              onClick={() => setMode('testnet')}
            >
              Monad Testnet<span>Zincir üzerinde sabotaj</span>
            </button>
          </div>
          {missing && <p role="alert">Testnet kontratı yapılandırılmadı.</p>}
          {joining ? (
            <>
              <label className="driver">
                <Icon name="enter" size={19} />
                <span>Oda kodu</span>
                <input
                  autoFocus
                  placeholder="8 karakter"
                  aria-label="Oda kodu"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              </label>
              <div className="joinActions">
                <button type="button" onClick={() => setJoining(false)}>
                  Geri
                </button>
                <button
                  type="submit"
                  disabled={disabled || code.length !== 8}
                  className="hot"
                >
                  Odaya katıl
                  <Icon name="arrow" />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="trackPick"
                disabled={mode === 'testnet'}
                onClick={() => setDrawing(true)}
              >
                <TrackShape path={course.path} />
                <div>
                  <small>Pist · {kilometres(course.length)}</small>
                  <b>{course.name}</b>
                </div>
                <em>{mode === 'testnet' ? 'Sabit' : course.custom ? 'Değiştir' : 'Kendin çiz'}</em>
              </button>
              <button
                type="submit"
                className="hot createRace"
                disabled={disabled}
              >
                <Icon name="flag" />
                {ready ? 'Yarış oluştur' : 'Kayseri yükleniyor…'}
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                className="joinRace"
                onClick={() => setJoining(true)}
              >
                <Icon name="enter" />
                Yarışa katıl<span>Oda kodu</span>
              </button>
            </>
          )}
          {state.error && <p role="alert">{state.error}</p>}
        </form>
        <div className="menuExtras">
          <button
            disabled={!scene || !ready}
            onClick={() =>
              setLink(
                connect(
                  state.room,
                  state.id || 'solo',
                  state.peers[0]?.id || '',
                  course,
                ),
              )
            }
          >
            <Icon name="person" size={18} />
            Tek kişilik yarış
          </button>
          <button onClick={free}>
            <Icon name="road" size={18} />
            Serbest sürüş
          </button>
        </div>
        {tip && (
          <p className="installTip">
            Tam ekran oynamak için tarayıcının Paylaş menüsünden “Ana Ekrana Ekle”yi seç, oyunu o simgeden aç.
            <button
              type="button"
              aria-label="İpucunu kapat"
              onClick={() => {
                localStorage.setItem('monarush.installTip', '1');
                setTip(false);
              }}
            >
              ✕
            </button>
          </p>
        )}
        <button className="garageLink" onClick={garage}>
          <Icon name="car" />
          Garaj<span>{carName}</span>
          <Icon name="arrow" size={18} />
        </button>
        <button className="garageLink" onClick={() => setAds(true)}>
          Reklam ver<span>Şehir panoları</span>
          <Icon name="arrow" size={18} />
        </button>
      </section>
      {drawing && (
        <TrackEditor
          initial={track}
          onClose={() => setDrawing(false)}
          onUse={(next) => {
            saveTrack(next);
            setTrack(next);
            setDrawing(false);
          }}
        />
      )}
      {ads && <BillboardMarket onClose={() => setAds(false)} />}
      <aside className="utilities">
        {canFullscreen && (
          <button data-fullscreen onClick={toggleFullscreen} aria-label={full ? 'Tam ekrandan çık' : 'Tam ekran'}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d={full ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6'} />
            </svg>
          </button>
        )}
        <button
          onClick={toggle}
          aria-label={sound ? 'Sesi kapat' : 'Sesi aç'}
          aria-pressed={sound}
        >
          <Icon name={sound ? 'sound' : 'mute'} />
        </button>
        <button
          onClick={() => setSettings(!settings)}
          aria-expanded={settings}
          aria-label="Ayarlar"
        >
          <Icon name="controls" />
        </button>
        {settings && (
          <div className="panel settings">
            <label>
              <input type="checkbox" checked={sound} onChange={toggle} /> Motor
              sesi
            </label>
            <b>Kontroller</b>
            <span>
              WASD · Sürüş
              <br />
              Space · Drift
              <br />Q / E · Bakış
              <br />V · Kamera
              <br />H · Korna
              <br />L · Selektör
              <br />F · Ekipman
              <br />
              Shift · Nitro
            </span>
          </div>
        )}
      </aside>
    </main>
  );
}
