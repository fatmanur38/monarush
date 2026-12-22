import { useEffect, useRef, type ReactNode } from 'react';
import type { BikeController } from '../lib/BikeController';
import { driveLandscape, useTouchScreen } from '../lib/screen';
import { touchSteer } from '../lib/touchSteer';
import './touch.css';

/** On-screen wheel and pedals. `children` are extra buttons above the pedals. */
export function TouchControls({ bike, children }: { bike: BikeController; children?: ReactNode }) {
  return useTouchScreen() ? <Pads bike={bike}>{children}</Pads> : null;
}

function Pads({ bike, children }: { bike: BikeController; children?: ReactNode }) {
  useEffect(() => {
    const release = driveLandscape();
    // The map credits start open and would cover the pedals. The (i) stays.
    const credits = document.querySelector('.city .maplibregl-ctrl-attrib');
    credits?.classList.remove('maplibregl-compact-show');
    credits?.removeAttribute('open');
    return () => {
      release();
      bike.releaseTouch();
    };
  }, [bike]);
  return (
    <div className="touch" lang="tr">
      <p className="touch-tip">Telefonu yan çevirirsen daha rahat sürersin</p>
      <div className="touch-left">
        <div className="touch-row">
          <TouchButton label="Korna" onHold={(down, id) => bike.setHorn(id, down)}>
            <path d="M4 9h5l7-5v16l-7-5H4zM20 8q4 4 0 8" />
          </TouchButton>
          <TouchButton label="Selektör" onHold={(down, id) => bike.setFlash(id, down)}>
            <path d="M14 4q10 0 10 8t-10 8h-2q-4-8 0-16ZM7 6H2M6 12H1M7 18H2" />
          </TouchButton>
        </div>
        <Wheel bike={bike} />
      </div>
      <div className="touch-right">
        <div className="touch-row">{children}</div>
        <div className="touch-row pedals">
          <TouchButton kind="drift" label="Drift" onHold={(down) => bike.setTouch(' ', down)} />
          <TouchButton kind="brake" label="Fren" onHold={(down) => bike.setTouch('s', down)} />
          <TouchButton kind="gas" label="Gaz" onHold={(down) => bike.setTouch('w', down)} />
        </div>
      </div>
    </div>
  );
}

function Wheel({ bike }: { bike: BikeController }) {
  const finger = useRef<number>(undefined);
  const turn = (pad: HTMLElement, x: number) => {
    const { left, width } = pad.getBoundingClientRect();
    const amount = touchSteer(x, left, width);
    bike.setTouchSteer(amount);
    pad.style.setProperty('--turn', String(amount));
  };
  const release = (e: React.PointerEvent<HTMLElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = undefined;
    bike.setTouchSteer(0);
    e.currentTarget.style.setProperty('--turn', '0');
  };
  return (
    <div
      className="touch-wheel"
      role="group"
      aria-label="Direksiyon"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (finger.current !== undefined) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        turn(e.currentTarget, e.clientX);
      }}
      onPointerMove={(e) => {
        if (finger.current === e.pointerId) turn(e.currentTarget, e.clientX);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" /></svg>
      <i />
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8" /></svg>
    </div>
  );
}

export function TouchButton({
  label,
  kind = 'small',
  disabled,
  active,
  onHold,
  children,
}: {
  label: string;
  kind?: 'small' | 'gas' | 'brake' | 'drift' | 'item';
  disabled?: boolean;
  active?: boolean;
  onHold: (down: boolean, source: string) => void;
  children?: ReactNode;
}) {
  const finger = useRef<number>(undefined);
  const release = (e: React.PointerEvent<HTMLElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = undefined;
    delete e.currentTarget.dataset.held;
    onHold(false, 'touch' + e.pointerId);
  };
  return (
    <button
      type="button"
      className={'touch-btn ' + kind}
      aria-label={label}
      aria-disabled={disabled}
      data-active={active || undefined}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0 || finger.current !== undefined) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.dataset.held = '';
        onHold(true, 'touch' + e.pointerId);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      {kind === 'small' ? <svg viewBox="0 0 26 24" aria-hidden="true">{children}</svg> : children}
      {kind !== 'small' && <span>{label}</span>}
    </button>
  );
}
