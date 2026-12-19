import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { Destination } from '../cities';
import { RIDE_PITCH, RIDE_ZOOM, STYLE_URL } from '../lib/style';
import { BikeController, type BikeState } from '../lib/BikeController';
import { AvatarLayer } from '../lib/avatarLayer';
import LocationSearch from './LocationSearch';

interface Props {
  dest: Destination;
  onBack: () => void;
  onSelect: (dest: Destination) => void;
  paused: boolean;
}

export default function City({ dest, onBack, onSelect, paused }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<BikeController | null>(null);
  const [speed, setSpeed] = useState(0);
  const [ready, setReady] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const blocked = paused || searchOpen;
  const blockedRef = useRef(blocked);
  const soundRef = useRef(soundOn);

  useEffect(() => { blockedRef.current = blocked; controllerRef.current?.setPaused(blocked); }, [blocked]);
  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    controllerRef.current?.setSoundEnabled(next);
  };

  useEffect(() => {
    if (!ref.current) return;

    const map = new maplibregl.Map({
      container: ref.current,
      style: STYLE_URL,
      center: dest.center,
      zoom: RIDE_ZOOM,
      pitch: RIDE_PITCH,
      bearing: 0,
      attributionControl: { compact: true },
      // We drive the camera ourselves while driving.
      interactive: false,
    });

    let controller: BikeController | null = null;

    map.on('style.load', () => {
      map.resize();
      const controller2 = new BikeController(map, dest.center, (s: BikeState) => {
        setSpeed(Math.abs(s.speed));
      });
      controller = controller2;
      controllerRef.current = controller2;
      controller2.setPaused(blockedRef.current);
      controller2.setSoundEnabled(soundRef.current);
      if (import.meta.env.DEV) (window as unknown as { __bike?: unknown }).__bike = controller2;
      controller2.start();
      map.addLayer(new AvatarLayer(controller2));
      setReady(true);
    });

    return () => {
      controller?.stop();
      controllerRef.current = null;
      map.remove();
    };
  }, [dest]);

  return (
    <div className="view">
      <div ref={ref} className="map" />

      <div className="top-right">
        <button className="back-btn" aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>{searchOpen ? 'Kapat ✕' : 'Konuma git'}</button>
        {ready && (
          <button className="sound-btn" onClick={toggleSound} title="Toggle engine sound">
            {soundOn ? '🔊' : '🔇'}
          </button>
        )}
        <button className="back-btn" onClick={onBack}>
          ← Küre
        </button>
      </div>

      <div className="hud hud-top">
        <h2>{dest.name}</h2>
        <p>Kia Rio · 06 DHF 54</p>
      </div>
      {searchOpen && <div className="destination-panel"><LocationSearch onSelect={place => { setSearchOpen(false); setReady(false); setSpeed(0); onSelect(place); }} /></div>}

      {ready && (
        <div className="hud hud-bottom">
          <div className="controls">
            <span><kbd>W</kbd> accelerate</span>
            <span><kbd>S</kbd> brake</span>
            <span><kbd>A</kbd>/<kbd>D</kbd> steer</span>
          </div>
          <div className="speedo">{Math.round(speed * 3.6)} km/h</div>
        </div>
      )}
    </div>
  );
}
