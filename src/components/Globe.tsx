import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { inKayseri, nearestCityName, type Destination } from '../cities';
import { STYLE_URL } from '../lib/style';
import LocationSearch from './LocationSearch';

interface Props {
  onSelect: (dest: Destination) => void;
  onMapReady: (map: maplibregl.Map | null) => void;
}

type GeoStatus = 'idle' | 'asking' | 'denied' | 'unavailable';

/** Resolve a friendly name for a clicked point: a labelled place feature under
 * the cursor, else the nearest curated city, else the raw coordinates. */
function resolveName(map: maplibregl.Map, e: maplibregl.MapMouseEvent): string {
  const { x, y } = e.point;
  const box: [maplibregl.PointLike, maplibregl.PointLike] = [
    [x - 40, y - 40],
    [x + 40, y + 40],
  ];
  const feats = map.queryRenderedFeatures(box);
  const place = feats.find(
    (f) => f.sourceLayer === 'place' && typeof f.properties?.name === 'string',
  );
  if (place) return String(place.properties!.name);

  const { lng, lat } = e.lngLat;
  return nearestCityName(lng, lat) ?? `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}

export default function Globe({ onSelect, onMapReady }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onSelect);
  useEffect(() => { cb.current = onSelect; }, [onSelect]);
  const [geo, setGeo] = useState<GeoStatus>('idle');
  const [collapsed, setCollapsed] = useState(false);

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeo('unavailable');
      return;
    }
    setGeo('asking');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { longitude: lng, latitude: lat } = pos.coords;
        cb.current({ center: [lng, lat], name: nearestCityName(lng, lat) ?? 'My location' });
      },
      () => setGeo('denied'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  useEffect(() => {
    if (!ref.current) return;

    const map = new maplibregl.Map({
      container: ref.current,
      style: STYLE_URL,
      center: [10, 25],
      zoom: 1.6,
      attributionControl: { compact: true },
    });

    if (import.meta.env.DEV) {
      const w = window as unknown as {
        __globe?: unknown;
        __ride?: (lng: number, lat: number, name?: string) => void;
      };
      w.__globe = map;
      w.__ride = (lng, lat, name = 'Test City') => cb.current({ center: [lng, lat], name });
    }

    let spinTimer: ReturnType<typeof setInterval> | undefined;
    map.on('style.load', () => {
      map.resize();
      map.setProjection({ type: 'globe' });
      onMapReady(map);

      const slowSpin = () => {
        if (map.isMoving() || map.getZoom() > 3) return;
        const c = map.getCenter();
        map.easeTo({ center: [c.lng + 0.4, c.lat], duration: 1000, easing: (t) => t });
      };
      spinTimer = setInterval(slowSpin, 1000);
      map.once('mousedown', () => clearInterval(spinTimer));
    });

    map.getCanvas().style.cursor = 'crosshair';

    map.on('zoomend', () => {
      setCollapsed(map.getZoom() >= 11 && inKayseri(map.getCenter().toArray()));
    });

    map.on('click', (e) => {
      const { lng, lat } = e.lngLat;
      cb.current({ center: [lng, lat], name: resolveName(map, e) });
    });

    return () => { clearInterval(spinTimer); onMapReady(null); map.remove(); };
  }, [onMapReady]);

  return (
    <div className="view">
      <div ref={ref} className="map" />
      <div className="hud hud-top">
        <h1>🌍 OpenWorld</h1>
        <p>Küreyi döndür · Yakınlaş · Bir noktaya tıkla ve sür</p>
      </div>
      <div className="destination-panel">
        {collapsed
          ? <button className="back-btn" onClick={() => setCollapsed(false)}>Konuma git</button>
          : <LocationSearch onSelect={onSelect} />}
      </div>

      <button className="locate-btn" onClick={useMyLocation} disabled={geo === 'asking'}>
        {geo === 'asking'
          ? 'Konum bulunuyor…'
          : geo === 'denied'
            ? '📍 Konum izni kapalı — haritadan seç'
            : geo === 'unavailable'
              ? '📍 Konum kullanılamıyor'
              : '📍 Bulunduğum yerden sür'}
      </button>
    </div>
  );
}
