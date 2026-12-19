import { useState, useEffect } from 'react';
import {
  traps,
  type Adapter,
  type Layout,
  type Plan,
  type TrapType,
} from '../adapter';
import { gates, slots, lengthMeters } from '../track';

const scale = Math.min(
  300 / Math.abs(gates.at(-1)!.x - gates[0].x),
  110 / Math.abs(gates.at(-1)!.y - gates[0].y),
);
const preview = gates.map((p) => [
  20 + (p.x - gates[0].x) * scale,
  130 - (p.y - gates[0].y) * scale,
]);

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
    trapType: 1,
    primarySlot: 5,
    fallbackSlot: 10,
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
  useEffect(
    () => link.prepare(locked, plan, setOther, start),
    [locked, link, plan, start],
  );
  return (
    <div className="rush cover">
      <section>
        <small>
          {link.label} · {left} sn
        </small>
        <h2>Gizli sabotaj</h2>
        <h3>Sivas Bulvarı / {lengthMeters} m</h3>
        <fieldset className="panel" disabled={locked}>
          <svg viewBox="0 0 340 150" aria-label="Üstten pist görünümü">
            <polyline
              points={preview.map((p) => p.join(',')).join(' ')}
              stroke="#7764ac"
              strokeWidth="24"
              fill="none"
            />
            {preview.map((p, i) => (
              <g key={i} transform={`translate(${p[0]} ${p[1]})`}>
                <circle
                  r="10"
                  fill={
                    Math.floor(plan.primarySlot / 3) === i
                      ? '#ff762f'
                      : Math.floor(plan.fallbackSlot / 3) === i
                        ? '#8653fd'
                        : '#16132b'
                  }
                />
                <text textAnchor="middle" y="4" fontSize="11" fill="white">
                  {!i ? 'S' : i === gates.length - 1 ? 'F' : i + 1}
                </text>
              </g>
            ))}
          </svg>
          <div className="pair">
            {(Object.keys(traps).map(Number) as TrapType[]).map((trapType) => (
              <button
                key={trapType}
                className={trapType === plan.trapType ? 'hot' : ''}
                onClick={() => setPlan({ ...plan, trapType })}
              >
                {traps[trapType].name} −{traps[trapType].cost}
              </button>
            ))}
          </div>
          <div className="pair">
            {(['primarySlot', 'fallbackSlot'] as const).map((key) => (
              <label key={key}>
                {key === 'primarySlot' ? 'Ana' : 'Yedek'} yuva
                <select
                  value={plan[key]}
                  onChange={(e) =>
                    setPlan({ ...plan, [key]: Number(e.target.value) })
                  }
                >
                  {slots.map(({ slotId, label }) => (
                    <option
                      key={slotId}
                      disabled={
                        plan[
                          key === 'primarySlot' ? 'fallbackSlot' : 'primarySlot'
                        ] === slotId
                      }
                      value={slotId}
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <b>Enerji 100 → {100 - traps[plan.trapType].cost}</b>
          {link.peer && (
            <span>
              {peerName} · {other ? 'Hazır' : 'Bekleniyor'}
              {link.hint}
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
