import { equipment } from '../effects/items';
import { useEffect, useState } from 'react';
import type { Map as CityMap } from 'maplibre-gl';
import type { BikeController } from '../../lib/BikeController';
import { driftAngle, stopped } from '../../lib/drivePhysics';
import type { Adapter, Layout } from '../local';
import { crosses, gates, point, pose, relative } from '../track';
import { course } from './course';

export interface Scene {
  bike: BikeController;
  map: CityMap;
  onMove: (fn: () => void) => () => void;
}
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
  const [hud, show] = useState({
    item: '',
    notice: '',
    boost: false,
    energy: layout.balances[link.id],
    used: 0,
    shield: false,
    wait: 0,
    ms: -3000,
    next: 1,
    speed: 0,
    drift: 0,
    angle: 0,
    rank: 1,
    done: false,
    distance: 85,
    other: 0,
  });
  useEffect(() => {
    const { bike, map } = scene,
      s = bike.state;
    let next = 1,
      opponent = 1,
      other = 0,
      finish = 0,
      running = false,
      lastReport = 0,
      opponentDistance = 85;
    const reset = () => {
      const start =
        next === 1 && link.peer
          ? point(10, link.id < link.peer ? -1.15 : 1.15)
          : gates[next - 1];
      Object.assign(s, stopped(), pose(start));
      map.jumpTo({
        center: s,
        bearing: (s.heading * 180) / Math.PI,
        pitch: 76,
      });
    };
    reset();
    let previous = { ...s };
    const kit = equipment(link, layout, s);
    map.addLayer(course(kit));
    const off = link.listen((e) => {
      if (e.type === 'race:progress' && e.nextGate) {
        opponent = e.nextGate;
        opponentDistance = e.distance ?? Infinity;
      }
      if (e.type === 'race:finish' && e.elapsedMs) other = e.elapsedMs;
    });
    function key(e: KeyboardEvent) {
      if (!running || e.repeat) return;
      kit.key(e.code);
      if (e.code === 'KeyR') {
        e.stopImmediatePropagation();
        reset();
        previous = { ...s };
      }
    }
    window.addEventListener('keydown', key, true);
    function refresh() {
      const now = Date.now(),
        ms = finish || now - layout.startsAtMs;
      if (!running && !finish && ms >= 0) {
        running = true;
        bike.setPaused(false);
      }
      const target = relative(s, gates[Math.min(next, gates.length - 1)]);
      const angle =
        Math.atan2(-target.side, -target.along) +
        gates[Math.min(next, gates.length - 1)].heading -
        s.heading;
      const distance = Math.hypot(target.along, target.side);
      const tie = link.id > link.peer;
      const behind =
        opponent > next ||
        (opponent === next &&
          (opponentDistance < distance ||
            (opponentDistance === distance && tie)));
      const rank =
        link.peer &&
        (other
          ? !finish || other < finish || (other === finish && tie)
          : !finish && behind)
          ? 2
          : 1;
      if (link.peer && running && now - lastReport >= 150) {
        link.send({
          type: 'race:progress',
          nextGate: next,
          elapsedMs: ms,
          distance,
        });
        lastReport = now;
      }
      if (!finish) map.triggerRepaint();
      show({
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
    }
    const unsubscribe = scene.onMove(() => {
      if (!running) return;
      const now = Date.now();
      kit.move(previous, now);
      if (crosses(relative(previous, gates[next]), relative(s, gates[next]))) {
        next++;
        lastReport = 0;
        if (next === gates.length) {
          finish = now - layout.startsAtMs;
          running = false;
          link.send({ type: 'race:finish', elapsedMs: finish });
          bike.setPaused(true);
          refresh();
        }
      }
      Object.assign(previous, s);
    });
    const timer = setInterval(() => {
      refresh();
      if (finish && (!link.peer || other)) clearInterval(timer);
    }, 80);
    return () => {
      unsubscribe();
      clearInterval(timer);
      kit.off();
      off();
      window.removeEventListener('keydown', key, true);
      bike.setPaused(true);
      if (map.getLayer('sivas')) map.removeLayer('sivas');
    };
  }, [scene, layout, link]);
  const count = link.peer ? 2 : 1;
  if (hud.done)
    return (
      <main className="cover">
        <section className="panel">
          <small>Yerel simülasyon · Sivas Bulvarı</small>
          <h2>
            FİNİŞ · {hud.rank}/{count}
          </h2>
          <p>{hud.used} ekipman kullanıldı</p>
          <p>Sen · {seconds(hud.ms)}</p>
          {link.peer && (
            <p>Rakip · {hud.other ? seconds(hud.other) : 'Bekleniyor'}</p>
          )}
          <button className="hot" onClick={retry}>
            Rövanş
          </button>
        </section>
      </main>
    );
  return (
    <div className={hud.boost ? 'raceHud nitro' : 'raceHud'}>
      <div className="timing">
        <small>Yerel simülasyon</small>
        <strong>
          {hud.rank}/{count} · {seconds(Math.max(0, hud.ms))}
        </strong>
        {hud.next === 7 ? 'Finiş' : 'Kapı ' + hud.next + '/6'} · {hud.distance}{' '}
        m
      </div>
      <div
        className="arrow"
        style={{ transform: 'rotate(' + hud.angle + 'rad)' }}
      >
        ↑
      </div>
      {hud.ms < 900 && (
        <div className="count">
          <h1>{hud.ms < 0 ? Math.ceil(-hud.ms / 1000) : 'GO!'}</h1>
          {layout.placements.map((t) => (
            <b key={t.slotId}>
              {t.kind} · {t.slotId}{' '}
            </b>
          ))}
        </div>
      )}
      <div className="speed">
        <strong>{hud.speed} km/h</strong>
        {hud.drift > 0 && <i>Drift {hud.drift}°</i>}Enerji · {hud.energy}
      </div>
      <div className="power">
        <small>{hud.notice || 'F · ' + (hud.item || 'Kutu bekleniyor')}</small>
        {hud.shield && ' ◈ Kalkan aktif'}
        <b>Shift · Nitro {hud.wait ? hud.wait + ' sn' : '−15'}</b>Space drift ·
        R son kapı
      </div>
    </div>
  );
}
