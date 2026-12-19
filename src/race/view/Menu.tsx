import { useState, useSyncExternalStore } from 'react';
import type { RoomClient } from '../../lib/multiplayer';
import './race.css';

export function Menu({
  room,
  free,
  sound,
  toggle,
  ready,
}: {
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
  const online = state.status === 'online';
  const disabled = !ready || !name.trim() || state.status === 'connecting';
  return (
    <main className="rush cover">
      <section>
        <small>▰ ▰ ▰  KAYSERİ  /  01</small>
        <h1>
          MONA<i>RUSH</i>
        </h1>
        <h3>Every Street Is a Racetrack</h3>
        <div className="panel">
          {online ? (
            <>
              <small>ODA KODU</small>
              <h2>{state.room}</h2>
              <p>
                {name}  /  {state.peers[0]?.name || 'Arkadaşını bekliyorsun…'}
              </p>
              <button onClick={room.leave}>Odadan ayrıl</button>
            </>
          ) : (
            <>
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
                onClick={() => room.create(name)}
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
                  onClick={() => room.join(name, code)}
                >
                  Odaya katıl
                </button>
              </div>
              {state.error && <p role="alert">{state.error}</p>}
            </>
          )}
          <button onClick={free}>Serbest sürüş  →</button>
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
              <p>WASD sürüş · Space drift · Q/E bakış · V kamera</p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
