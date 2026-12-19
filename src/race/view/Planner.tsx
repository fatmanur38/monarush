import { useState, useEffect } from 'react';
import {
  traps,
  type Adapter,
  type Layout,
  type Plan,
  type TrapType,
} from '../adapter';
import { gates, slots, lengthMeters } from '../track';

import { Icon } from '../ui/Graphics';
const effects = {
  1: ['mine', 'Yavaşlatır'],
  2: ['ice', 'Kaydırır'],
  3: ['barrier', 'Yolu daraltır'],
} as const;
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
    const end = link.deadline;
    const timer = setInterval(() => {
      const value = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(value);
      if (!value) lock(true);
    }, 250);
    return () => clearInterval(timer);
  }, [link]);
  useEffect(
    () => link.prepare(locked, plan, setOther, start),
    [locked, link, plan, start],
  );
  return (
    <div className="cover solo">
      <section className="panel setup">
        <small>
          {link.label} · {left} sn
        </small>
        <h2>Gizli sabotaj</h2>

        <fieldset className="plan" disabled={locked}>
          <Choices plan={plan} setPlan={setPlan} />
          {link.peer && (
            <span>
              {peerName} · {other ? 'Hazır' : 'Bekleniyor'}
              {link.hint}
            </span>
          )}
          <button className="hot" onClick={() => lock(true)}>
            {locked ? 'Kilitlendi' : 'Seçimi kilitle'}
          </button>
        </fieldset>
      </section>
    </div>
  );
}

export function Choices({
  plan,
  setPlan,
}: {
  plan: Plan;
  setPlan: (plan: Plan) => void;
}) {
  return (
    <>
      <div className="pair traps">
        {(Object.keys(traps).map(Number) as TrapType[]).map((trapType) => (
          <button
            type="button"
            key={trapType}
            aria-pressed={trapType === plan.trapType}
            onClick={() => setPlan({ ...plan, trapType })}
          >
            <Icon name={effects[trapType][0]} size={30} />
            {traps[trapType].name}
            <b>
              <Icon name="bolt" size={14} />
              {traps[trapType].cost}
            </b>
            <span>{effects[trapType][1]}</span>
          </button>
        ))}
      </div>
      <div className="planStats">
        <small>Sivas Bulvarı · {lengthMeters} m</small>
        <span>
          Kabul edilirse <b>{100 - traps[plan.trapType].cost}</b> enerji kalır
        </span>
      </div>
      <div
        className="roadPlan"
        role="img"
        aria-label="Başlangıçtan finişe, üst şerit sol, alt şerit sağ"
      >
        {gates.map((_, i) => (
          <div key={i}>
            {i === 0 ? (
              'Başlangıç'
            ) : i === gates.length - 1 ? (
              'Finiş'
            ) : (
              <>
                <small>{i + 1}</small>
                {slots
                  .filter((slot) => slot.gateId === i + 1)
                  .sort((a, b) => b.area - a.area)
                  .map(({ slotId, label }) => {
                    const mark =
                      slotId === plan.primarySlot
                        ? 'A'
                        : slotId === plan.fallbackSlot
                          ? 'Y'
                          : '';
                    return (
                      <b key={slotId} title={label} data-mark={mark}>
                        {mark}
                      </b>
                    );
                  })}
              </>
            )}
          </div>
        ))}
      </div>
      <div className="pair">
        {(['primarySlot', 'fallbackSlot'] as const).map((key) => (
          <label key={key}>
            <span className="caps">
              {key === 'primarySlot' ? 'A · Ana konum' : 'Y · Yedek konum'}
            </span>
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
    </>
  );
}
