import type { Scene } from '../race/view/Race';
import { Menu } from '../race/view/Menu';
import SquareTour from './SquareTour';
import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { inKayseri, type Destination } from '../cities';
import { setupBuildings } from '../lib/buildings';
import { RIDE_PITCH, RIDE_ZOOM, STYLE_URL } from '../lib/style';
import { BikeController, type BikeState } from '../lib/BikeController';
import { AvatarLayer } from '../lib/avatarLayer';
import LocationSearch from './LocationSearch';
import StreetView from './StreetView';
import { loadDistrict } from '../lib/district';
import { driftAngle } from '../lib/drivePhysics';
import type { RoomClient } from '../lib/multiplayer';
import PeerMarkers from './PeerMarkers';

interface Props {
  menu: boolean;
  setMenu: (value:boolean)=>void;
  dest: Destination;
  onBack: () => void;
  onSelect: (dest: Destination) => void;
  paused: boolean;
  onMapReady: (map: maplibregl.Map | null) => void;
  room: RoomClient;
}

export default function City({ menu, setMenu, dest, onBack, onSelect, paused, onMapReady, room }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<BikeController | null>(null);
  const [scene,setScene] = useState<Scene>();
  const [speed, setSpeed] = useState(0);
  const [roadName, setRoadName] = useState('');
  const [drift, setDrift] = useState(0);
  const [street, setStreet] = useState<BikeState | null>(null);
  const [ready, setReady] = useState<maplibregl.Map | null>(null);
  const [nearSquare, setNearSquare] = useState(false);
  const [tour, setTour] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const blocked = menu || paused || searchOpen || !!street || tour;
  const blockedRef = useRef(blocked);
  const soundRef = useRef(soundOn);

  useEffect(() => {
    blockedRef.current = blocked;
    controllerRef.current?.setPaused(blocked);
  }, [blocked]);
  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    controllerRef.current?.setSoundEnabled(next);
  };

  useEffect(() => {
    if (!ref.current) return;

    const map = new maplibregl.Map({
      container: ref.current,

      center: dest.center,
      zoom: RIDE_ZOOM,
      pitch: RIDE_PITCH,
      maxPitch: 84,
      maxZoom: 23,
      canvasContextAttributes: { antialias: true },
      bearing: 0,
      attributionControl: { compact: true },
      // We drive the camera ourselves while driving.
      interactive: false,
    });

    let controller: BikeController | null = null;
    let stopBuildings: (() => void) | undefined;

    let disposed = false;
    const local = inKayseri(dest.center);
    const loading = local ? loadDistrict() : undefined;
    map.on('style.load', async () => {
      const district = await loading;
      if (disposed) return;
      map.setSky({ 'sky-color': '#6cadd9', 'horizon-color': '#c7dae7', 'sky-horizon-blend': 0.21 });
      map.resize();
      stopBuildings = setupBuildings(map, local, () => controller?.state, !!district);
      let raceMove: (()=>void) | undefined;
      const controller2 = new BikeController(
        map,
        dest.center,
        (s: BikeState) => {
          room.updateLocal(s);
          if (raceMove) return raceMove();
          setNearSquare(!!district && Math.hypot((s.lng - 35.48785) * 87000, (s.lat - 38.7221) * 111320) < 145);
          const atLandmark =
            dest.landmark &&
            Math.hypot((s.lng - dest.landmark[0]) * 87000, (s.lat - dest.landmark[1]) * 111320) < 95;
          setRoadName(atLandmark ? dest.name : s.street || '');
          setSpeed(Math.round(s.speed * 3.6));
          setDrift(driftAngle(s));
        },
        district,
        dest.landmark,
      );
      setScene(district ? {
        bike: controller2, map,
        onMove(fn) {
          raceMove = fn;
          return () => { raceMove = undefined; };
        },
      } : undefined);
      controller = controller2;
      controllerRef.current = controller2;

      controller2.setSoundEnabled(soundRef.current);
      if (import.meta.env.DEV) (window as unknown as { __bike?: unknown }).__bike = controller2;
      controller2.start();
      controller2.setPaused(blockedRef.current);
      map.addLayer(new AvatarLayer(controller2, district, room));
      onMapReady(map);
      setReady(map);
    });

    // Overzoomed line labels and directional icons overflow MapLibre's
    // symbol buffers at street scale. Ground signs take over at that range.
    map.setStyle(STYLE_URL, {
      transformStyle: (_, next) => ({
        ...next,
        layers: next.layers.map((l) =>
          l.type === 'symbol' ? { ...l, maxzoom: Math.min(l.maxzoom ?? 24, 20) } : l,
        ),
      }),
    });
    return () => {
      disposed = true;
      onMapReady(null);
      stopBuildings?.();
      if (controller) room.updateLocal({ ...controller.state, speed: 0, wheelAngle: 0, braking: false });
      controller?.stop();
      controllerRef.current = null;
      map.remove();
    };
  }, [dest, onMapReady, room]);

  return (
    <div className="view city">
      <div ref={ref} className="map" />
      {ready && <PeerMarkers map={ready} client={room} />}

      {menu ? <Menu scene={scene} room={room} ready={!!ready} free={()=>setMenu(false)} sound={soundOn} toggle={toggleSound}/> : <>
      {!blocked && <button className="home" onClick={()=>setMenu(true)}>MONARUSH</button>}
      {!tour && (
        <div className="top-right">
          <button className="back-btn" aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
            {searchOpen ? 'Kapat ✕' : 'Konuma git'}
          </button>
          {ready && (
            <button
              className="back-btn"
              aria-haspopup="dialog"
              onClick={() => {
                if (controllerRef.current) setStreet({ ...controllerRef.current.state });
              }}
            >
              Street View
            </button>
          )}
          {ready && (
            <button className="sound-btn" onClick={toggleSound} title="Toggle engine sound">
              {soundOn ? '🔊' : '🔇'}
            </button>
          )}
          <button className="back-btn" onClick={onBack}>
            ← Küre
          </button>
        </div>
      )}
      {street && <StreetView position={street} onClose={() => setStreet(null)} />}

      <div className="hud hud-top">
        <h2>
          {inKayseri(dest.center) && !/kayseri/i.test(roadName || dest.name) && 'Kayseri · '}
          {roadName || dest.name}
        </h2>
        <p>Kia Rio · 06 DHF 54</p>
      </div>
      {searchOpen && (
        <div className="destination-panel">
          <LocationSearch
            onSelect={(place) => {
              setSearchOpen(false);
              setReady(null);
              setNearSquare(false);
              setRoadName('');
              setSpeed(0);
              onSelect(place);
            }}
          />
        </div>
      )}

      {ready && tour && !paused && <SquareTour map={ready} onClose={() => setTour(false)} />}
      {ready && !tour && (
        <div className="hud hud-bottom">
          {nearSquare && !blocked && (
            <button className="back-btn tour-entry" onClick={() => setTour(true)}>
              Meydanı havadan gör
            </button>
          )}
          <div className="look-controls">
            <span>
              <kbd>Q</kbd> Sol
            </span>
            <span>
              <kbd>E</kbd> Sağ
            </span>
            <span>
              <kbd>C</kbd> Arka
            </span>
            <span>Sürükle · 360°</span>
            <span>Kaydır · Yakınlaş</span>
            <span>
              <kbd>V</kbd> Sıfırla
            </span>
          </div>
          <div className="controls">
            <span>
              <kbd>W</kbd> Gaz
            </span>
            <span>
              <kbd>S</kbd> Fren
            </span>
            <span>
              <kbd>A</kbd>/<kbd>D</kbd> Yön
            </span>
            <span>
              <kbd>Boşluk</kbd> Drift
            </span>
            <span>
              <kbd>R</kbd> Hizala
            </span>
          </div>
          <div className="speedo">
            {speed < 0 && 'Geri · '}
            {Math.abs(speed)} km/h
            {drift > 0 && <span className="drift-angle">Drift {drift}°</span>}
          </div>
        </div>
      )}
      </>}
    </div>
  );
}
