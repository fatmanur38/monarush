import { useState, useEffect } from 'react';
import {
  costs,
  mockLayout,
  type Adapter,
  type Layout,
  type Plan,
} from '../local';
import { gates, slots } from '../track';

export function Planner({
  link,
  peerName,
  start,
}: {
  link: Adapter;
  peerName: string;
  start: (l: Layout) => void;
}) {
  const [plan, setPlan] = useState<Plan>({
    kind: 'Mayın',
    main: '2.2',
    backup: '4.1',
  });
  const [left, setLeft] = useState(20);
  const [locked, lock] = useState(false);
  const [other, setOther] = useState(false);
  useEffect(() => {
    const end = Date.now() + 20000;
    const timer = setInterval(() => {
      const value = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(value);
      if (!value) lock(true);
    }, 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const { id, peer } = link;
    if (!peer) {
      if (locked) start(mockLayout([[id, plan]]));
      return;
    }
    // The lower player ID supplies the round ID. Share a plan only once both lock.
    const host = id < peer;
    const ready = () => link.send({ type: 'race:ready', ready: locked });
    ready();
    const timer = setInterval(ready, 500);
    const off = link.listen((e) => {
      if (e.type === 'race:ready') {
        setOther(!!e.ready);
        if (!host) link.roundId = e.roundId;
        if (locked && e.ready && !host)
          link.send({ type: 'race:reveal', plan });
      }
      if (locked && host && e.type === 'race:reveal' && e.plan) {
        const layout = mockLayout([
          [id, plan],
          [peer, e.plan],
        ]);
        link.send({ type: 'race:layout', layout });
        start(layout);
      }
      if (!host && locked && e.type === 'race:layout' && e.layout)
        start(e.layout);
    });
    return () => {
      clearInterval(timer);
      off();
    };
  }, [locked, link, plan, start]);
  return (
    <div className="rush cover">
      <section>
        <small>Yerel simülasyon · {left} sn</small>
        <h2>Gizli sabotaj</h2>
        <h3>Sivas Bulvarı / 640 m</h3>
        <fieldset className="panel" disabled={locked}>
          <svg viewBox="0 0 340 150" aria-label="Üstten pist görünümü">
            <polyline
              points={gates
                .map((p) =>
                  [
                    12 + (p.x - gates[7].x) * 0.52,
                    20 + (gates[0].y - p.y) * 0.52,
                  ].join(','),
                )
                .join(' ')}
              stroke="#7764ac"
              strokeWidth="24"
              fill="none"
            />
            {gates.map((p, i) => (
              <g
                key={i}
                transform={`translate(${12 + (p.x - gates[7].x) * 0.52} ${20 + (gates[0].y - p.y) * 0.52})`}
              >
                <circle
                  r="10"
                  fill={
                    plan.main.startsWith(i + '.')
                      ? '#ff762f'
                      : plan.backup.startsWith(i + '.')
                        ? '#8653fd'
                        : '#16132b'
                  }
                />
                <text textAnchor="middle" y="4" fontSize="11" fill="white">
                  {!i ? 'S' : i === 7 ? 'F' : i}
                </text>
              </g>
            ))}
          </svg>
          <div className="pair">
            {(Object.keys(costs) as Plan['kind'][]).map((kind) => (
              <button
                key={kind}
                className={kind === plan.kind ? 'hot' : ''}
                onClick={() => setPlan({ ...plan, kind })}
              >
                {kind} −{costs[kind]}
              </button>
            ))}
          </div>
          <div className="pair">
            {(['main', 'backup'] as const).map((key) => (
              <label key={key}>
                {key === 'main' ? 'Ana' : 'Yedek'} yuva
                <select
                  value={plan[key]}
                  onChange={(e) => setPlan({ ...plan, [key]: e.target.value })}
                >
                  {slots.map(({ slotId }) => (
                    <option
                      key={slotId}
                      disabled={
                        plan[key === 'main' ? 'backup' : 'main'] === slotId
                      }
                      value={slotId}
                    >
                      {slotId[0]} · {['Sol', 'Orta', 'Sağ'][+slotId[2]]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <b>Enerji 100 → {100 - costs[plan.kind]}</b>
          {link.peer && (
            <span>
              {peerName} · {other ? 'Hazır' : 'Bekleniyor'} · Aynı profilde iki
              sekme
            </span>
          )}
          <button className="hot" onClick={() => lock(true)}>
            {locked ? 'Kilitlendi' : 'Seçimleri kilitle'}
          </button>
        </fieldset>
      </section>
    </div>
  );
}
