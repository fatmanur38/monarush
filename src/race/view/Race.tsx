import { stockLabels } from '../strategy/stock';
import type { Stock } from '../strategy/model';
import '../strategy/strategy.css';
import { Icon } from '../ui/Graphics';
import { countdown, raceNotice } from '../ui/presentation';
import { TouchButton, TouchControls } from '../../components/TouchControls';
import { useEffect, useRef, useState } from 'react';
import type { Map as CityMap } from 'maplibre-gl';
import type { BikeController } from '../../lib/BikeController';
import { driftAngle, stopped } from '../../lib/drivePhysics';
import { traps, type Adapter, type Layout } from '../adapter';
import { gates, pose, relative, slots } from '../track';
import { course } from './course';

export interface Scene {
  bike: BikeController;
  map: CityMap;
  onMove: (fn: () => void) => () => void;
}
const firstDistance = Math.round(
  Math.hypot(gates[1].x - gates[0].x, gates[1].y - gates[0].y),
);
const seconds = (ms: number) => (ms / 1000).toFixed(2) + ' s';
export function Race({
  scene,
  link,
  layout,
  retry,
}: {
  scene: Scene;
  link: Adapter;
  layout: Layout;
  retry: () => void;
}) {
  const [hud, show] = useState(() => ({
    stock: undefined as Stock | undefined,
    item: '',
    notice: '',
    boost: false,
    energy: layout.balances[link.id],
    used: 0,
    shield: false,
    wait: 0,
    ms: Date.now() - layout.startsAtMs,
    next: 1,
    speed: 0,
    drift: 0,
    angle: 0,
    rank: 1,
    done: false,
    distance: firstDistance,
    other: 0,
  }));
  const press = useRef<(code: string) => void>(undefined);
  useEffect(() => {
    const { bike, map } = scene,
      s = bike.state;
    const session = link.session(layout, s);
    const { kit } = session;
    let running = false;
    let next = 1;
    let standing = -1;
    const reset = () => {
      const start = next === 1 ? link.spawn : gates[next - 1];
      Object.assign(s, stopped(), pose(start));
      map.jumpTo({
        center: s,
        bearing: (s.heading * 180) / Math.PI,
        pitch: 76,
      });
    };
    reset();
    if (link.network) bike.acceptGrid();
    let previous = { ...s };
    map.addLayer(course(kit));
    function key(e: KeyboardEvent) {
      if (e.code === 'KeyF') e.stopImmediatePropagation();
      if (!running || e.repeat) return;
      if (e.code === 'KeyR') e.stopImmediatePropagation();
      act(e.code);
    }
    function act(code: string) {
      if (!running) return;
      kit.key(code);
      if (code !== 'KeyR' || link.network) return;
      reset();
      previous = { ...s };
    }
    press.current = act;
    window.addEventListener('keydown', key, true);
    function refresh() {
      const now = Date.now();
      const status = session.read(now);
      next = status.next;
      // Arches already passed are hidden, so their posts go too.
      if (next !== standing) {
        standing = next;
        bike.obstacles.setGates(gates.slice(Math.max(0, next - 1)));
      }
      const { finish, rank, other } = status;
      const ms = finish || now - layout.startsAtMs;
      if (finish && running) {
        running = false;
        bike.setPaused(true);
      }
      if (!running && !finish && ms >= 0) {
        running = true;
        bike.setPaused(false);
      }
      const target = relative(s, gates[Math.min(next, gates.length - 1)]);
      const angle =
        Math.atan2(target.side, -target.along) +
        gates[Math.min(next, gates.length - 1)].heading -
        s.heading;
      const distance = Math.hypot(target.along, target.side);
      if (!finish) map.triggerRepaint();
      show({
        stock: undefined,
        ...kit.read(now),
        next,
        rank,
        ms,
        speed: Math.round(Math.abs(s.speed) * 3.6),
        drift: driftAngle(s),
        angle,
        distance: Math.round(distance),
        done: !!finish,
        other,
      });
      if (finish && (!link.peer || other)) clearInterval(timer);
    }
    const timer = setInterval(refresh, 80);
    const unsubscribe = scene.onMove(() => {
      if (!running) return;
      session.move(previous, Date.now());
      Object.assign(previous, s);
    });
    return () => {
      unsubscribe();
      clearInterval(timer);
      session.close();
      window.removeEventListener('keydown', key, true);
      press.current = undefined;
      bike.setPaused(true);
      bike.obstacles.setGates([]);
      if (map.getLayer('sivas')) map.removeLayer('sivas');
    };
  }, [scene, layout, link]);
  const count = link.count;
  if (hud.done)
    return (
      <main className="cover">
        <section className="panel">
          <small>{link.label} · İstasyon → Meydan → Forum yönü</small>
          <h2>
            FİNİŞ · {hud.rank}/{count}
          </h2>
          <p>{hud.used} ekipman kullanıldı</p>
          <p>Sen · {seconds(hud.ms)}</p>
          {link.peer && (
            <p>Rakip · {hud.other ? seconds(hud.other) : 'Bekleniyor'}</p>
          )}
          {link.network ? (
            <p>Diğer oyuncular bekleniyor…</p>
          ) : (
            <button className="hot" onClick={retry}>
              Rövanş
            </button>
          )}
        </section>
      </main>
    );
  const cue = countdown(hud.ms);
  const { stock } = hud;
  const final = hud.next === gates.length - 1;
  const itemIcon =
    hud.item === 'Kalkan'
      ? 'shield'
      : hud.item === 'Nitro'
        ? 'bolt'
        : hud.item === 'Bomba'
          ? 'bomb'
          : 'box';
  const notice = raceNotice(hud.notice);
  const tap = (down: boolean, code: string) => {
    if (down) press.current?.(code);
  };
  return (
    <>
    <TouchControls bike={scene.bike}>
      {!link.network && (
        <TouchButton label="Son kapıya dön" onHold={(down) => tap(down, 'KeyR')}>
          <path d="M5 12a8 8 0 1 0 3-6M4 3v5h5" />
        </TouchButton>
      )}
      {stock && (
        <>
          <TouchButton kind="item" label="Bomba" disabled={!stock.bombs} onHold={(down) => tap(down, 'Digit1')}>
            <Icon name="bomb" size={22} />
            <b>{stock.bombs}</b>
          </TouchButton>
          <TouchButton kind="item" label="Kalkan" active={hud.shield} disabled={!stock.shields} onHold={(down) => tap(down, 'Digit2')}>
            <Icon name="shield" size={22} />
            <b>{stock.shields}</b>
          </TouchButton>
        </>
      )}
      <TouchButton kind="item" label={hud.item || 'Kutu'} active={hud.shield && !stock} disabled={!hud.item} onHold={(down) => tap(down, 'KeyF')}>
        <Icon name={itemIcon} size={22} />
      </TouchButton>
      <TouchButton kind="item" label={hud.wait && !hud.boost ? hud.wait + ' sn' : 'Nitro'} active={hud.boost} disabled={!!hud.wait && !hud.boost} onHold={(down) => tap(down, 'ShiftLeft')}>
        <Icon name="bolt" size={22} />
        {!!stock?.nitros && <b>{stock.nitros}</b>}
      </TouchButton>
    </TouchControls>
    <div className={hud.boost ? 'raceHud nitro' : 'raceHud'}>
      <div className="timing">
        <strong key={hud.rank}>{hud.rank}</strong>
        <div>
          {' '}
          / {count}{' '}
          <small>
            Kapı {hud.next + 1}/{gates.length}
          </small>
        </div>
        <b>{seconds(Math.max(0, hud.ms))}</b>
      </div>
      <div className="navigation" hidden={hud.ms < 0}>
        <span style={{ transform: 'rotate(' + hud.angle + 'rad)' }}>
          <Icon name="direction" size={30} />
        </span>
        <div>
          <small>
            {final ? 'Finiş' : hud.next ? 'Sonraki kapı' : 'Başlangıç'}
          </small>
          {hud.distance} m
        </div>
      </div>
      {cue !== null ? (
        <div className="count">
          <h1 key={cue}>{cue}</h1>
          {hud.ms < 0 && (
            <div>
              <small>
                {link.label}
                {link.label === 'Monad Testnet' && ' · 6/6 Pist doğrulandı'}
              </small>
              {layout.placements.map((t) => (
                <b key={t.slotId}>
                  {traps[t.trapType].name} ·{' '}
                  {slots.find((s) => s.slotId === t.slotId)?.label}
                </b>
              ))}
            </div>
          )}
        </div>
      ) : notice ? (
        <div key={notice} className="rushNotice">
          {notice}
        </div>
      ) : (
        final && <div className="rushNotice">Son kapı</div>
      )}
      <div className="speed">
        {hud.drift > 0 && <i>Drift {hud.drift}°</i>}
        <div>
          <strong>{hud.speed}</strong> km/h
        </div>
        <div className="charge" data-low={hud.energy < 15}>
          <span style={{ transform: 'scaleX(' + hud.energy / 100 + ')' }} />
        </div>
        <small>
          Enerji {hud.energy} <kbd>Shift</kbd> Nitro{' '}
          {hud.boost
            ? 'aktif'
            : hud.wait
              ? hud.wait + ' sn'
              : stock?.nitros
                ? 'stoktan'
                : '−15'}
        </small>
      </div>
      <div className="power">
        <div key={hud.item} className={hud.item ? 'loaded' : ''}>
          <Icon name={itemIcon} size={28} />
          {hud.item || 'Kutu bekleniyor'} <kbd>F</kbd>
        </div>
        {stock ? (
          <section className="mkr-stock" aria-label="Satın alınan ekipman">
            {stockLabels.map(([key, button, name]) => (
              <span key={key} data-empty={!stock[key]}>
                <kbd>{button}</kbd> {name} <strong>{stock[key]}</strong>
              </span>
            ))}
          </section>
        ) : (
          hud.ms < 0 && (
            <small className="mkr-legacy">MKR onayı yok · Standart araç</small>
          )
        )}
        {hud.shield && <b>Kalkan aktif</b>}
        <small>
          H Korna · L Selektör · Space Drift {!link.network && '· R Son kapı'}
        </small>
      </div>
    </div>
    </>
  );
}
