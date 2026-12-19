import type { ReactNode } from 'react';
import { traps, type Plan, type TrapType } from '../adapter';
import {
  blank,
  budget,
  cost,
  planFor,
  presets,
  products,
  stats,
  validStrategy,
  type Product,
  type StrategyV1,
} from './model';
import './strategy.css';

const paths = {
  engine:
    'M3 9h4l2-3h8v3h3v9H8l-3-3H3z M1 8v8M10 3h6M13 3v3M23 10v6M10 10v4m4-4v4',
  turbo:
    'M19 10a8 8 0 1 0-8 10h10v-5h-5a5 5 0 1 1 1-6h5V4h-6 M11 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
  tires:
    'M7 2h10l2 3v14l-2 3H7l-2-3V5z M5 6l5 3m9-3-5 3M5 11l5 3m9-3-5 3M5 16l5 3m9-3-5 3M12 2v20',
  armor:
    'M3 5l5-3 4 5 4-5 5 3-2 5 1 10-8 2-8-2 1-10z M8 11l4 2 4-2m-8 5 4 2 4-2',
  bombs:
    'M16 10a7.5 7.5 0 1 1-6-3l2-3 6 4z M6 14a4 4 0 0 1 3-4M16 6l3-3m2 2 1 1m-6-4V1',
  nitros: 'M9 3h6v4l3 3v11H6V10l3-3z M8 3h8 M13 10l-4 5h5l-3 4',
  shields: 'M3 5l9-3 9 3v6q-1 7-9 11-8-4-9-11z M8 11l3 3 5-6',
  1: 'M2 15l3-5h14l3 5v4H2z M8 10V7h8v3 M6 15h2m4 0h2m4 0h1 M12 4V1M4 4l2 2m14-2-2 2',
  2: 'M12 1v22M2 6l20 12M2 18 22 6M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4M21 14l-4 1 1 4',
  3: 'M2 6h20v10H2zM5 16v5m14-5v5M3 15l6-9m0 10 6-10m0 10 6-10',
};
function SymbolMark({ id }: { id: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[id]} />
    </svg>
  );
}
const categories: [string, Product[]][] = [
  ['Performans', ['engine', 'turbo', 'tires', 'nitros']],
  ['Saldırı', ['bombs']],
  ['Savunma', ['armor', 'shields']],
];
const trapEffects = { 1: 'Yavaşlatır', 2: 'Kaydırır', 3: 'Hız keser' };
export function Store({
  plan,
  setPlan,
  name,
  locked,
  children,
}: {
  plan: Plan;
  setPlan: (p: Plan) => void;
  name: string;
  locked: boolean;
  children: ReactNode;
}) {
  const s = plan.strategy!;
  const spent = cost(s);
  function apply(next: StrategyV1) {
    if (!locked && validStrategy(next)) setPlan(planFor(next));
  }
  return (
    <div className="mkr">
      <header>
        <div>
          <small>{locked ? 'Hazır' : 'Gizli seçim'}</small>
          <strong>{name}</strong>
        </div>
        <div>
          <small>Bütçe</small>
          <strong>{budget} MKR</strong>
        </div>
        <div>
          <small>Harcanan</small>
          <strong>{spent} MKR</strong>
        </div>
        <div aria-live="polite">
          <small>Kalan</small>
          <strong>{budget - spent} MKR</strong>
        </div>
        <i style={{ width: (spent / budget) * 100 + '%' }} />
      </header>
      <div className="mkr-presets">
        {Object.entries(presets).map(([label, preset]) => (
          <button
            key={label}
            type="button"
            aria-pressed={Object.entries(preset).every(
              ([k, v]) =>
                k === 'primarySlot' ||
                k === 'fallbackSlot' ||
                s[k as keyof StrategyV1] === v,
            )}
            onClick={() =>
              apply({
                ...preset,
                primarySlot: s.primarySlot,
                fallbackSlot: s.fallbackSlot,
              })
            }
          >
            {label}
          </button>
        ))}
        <button type="button" onClick={() => apply(blank)}>
          Sıfırla
        </button>
      </div>
      <div className="mkr-build">
        <div>
          {categories.map(([title, keys]) => (
            <section key={title}>
              <h3>{title}</h3>
              {keys.map((k) => {
                const p = products[k];
                const change = (by: number) => ({ ...s, [k]: s[k] + by });
                return (
                  <div className="mkr-item" key={k} data-on={s[k] > 0}>
                    <SymbolMark id={k} />
                    <div>
                      <b>{p.name}</b>
                      <span>{p.effect}</span>
                    </div>
                    <em>{p.price} MKR</em>
                    <button
                      type="button"
                      aria-label={p.name + ' azalt'}
                      disabled={!s[k]}
                      onClick={() => apply(change(-1))}
                    >
                      −
                    </button>
                    <output aria-label={p.name}>
                      {s[k]}
                      <span>/{p.max}</span>
                    </output>
                    <button
                      type="button"
                      aria-label={p.name + ' artır'}
                      disabled={!validStrategy(change(1))}
                      onClick={() => apply(change(1))}
                    >
                      +
                    </button>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
        <div>
          <h3>01 / Araç profili</h3>
          {stats(s).map(([label, value, ratio]) => (
            <div className="mkr-stat" key={label}>
              {label}
              <i>
                <b style={{ width: Number(ratio) * 100 + '%' }} />
              </i>
              <strong>{value}</strong>
            </div>
          ))}
          <div className="mkr-bag">
            {(['bombs', 'shields', 'nitros'] as const).map((k) => (
              <span key={k}>
                <SymbolMark id={k} />
                {s[k]} {products[k].name}
              </span>
            ))}
          </div>
          <h3>
            02 / Sabotaj <span>Tek seçim</span>
          </h3>
          <div className="mkr-traps">
            {([1, 2, 3] as TrapType[]).map((t) => {
              const next = { ...s, trapType: t };
              const price = cost({ ...blank, trapType: t });
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={s.trapType === t}
                  disabled={!validStrategy(next)}
                  onClick={() => apply(next)}
                >
                  <SymbolMark id={t} />
                  <b>{traps[t].name}</b>
                  <em>{price} MKR</em>
                  <span>{trapEffects[t]}</span>
                </button>
              );
            })}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
