import { useState, useEffect } from 'react';
import type { Adapter, Layout, Plan } from '../adapter';
import type { Course } from '../track';
import { Store } from '../strategy/Store';
import { planFor } from '../strategy/model';
export function Planner({
  link,
  peerName,
  start,
}: {
  link: Adapter;
  peerName: string;
  start: (l: Layout) => void;
}) {
  const [plan, setPlan] = useState<Plan>(() => planFor());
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
    <div className="cover solo mkr-cover">
      <section className="panel setup">
        <small>
          {link.label} · {left} sn
        </small>
        <h2>Blind Garage</h2>

        <fieldset className="plan" disabled={locked}>
          <Choices
            course={link.course}
            name={link.id}
            locked={locked}
            plan={plan}
            setPlan={setPlan}
          />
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

export function Choices({
  course: { gates, slots, rows },
  name,
  locked,
  plan,
  setPlan,
}: {
  course: Course;
  name: string;
  locked: boolean;
  plan: Plan;
  setPlan: (plan: Plan) => void;
}) {
  return (
    <Store name={name} locked={locked} plan={plan} setPlan={setPlan}>
      <div
        className="roadPlan"
        role="img"
        aria-label="Başlangıçtan finişe, üst şerit sol, alt şerit sağ"
      >
        {[0, ...rows, gates.length - 1].map((i) => (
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
                setPlan(
                  planFor({ ...plan.strategy!, [key]: Number(e.target.value) }),
                )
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
    </Store>
  );
}
