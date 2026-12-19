import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Map } from 'maplibre-gl';
import { inKayseri } from '../cities';
import { firstBuildingLayer, ROOFS, SHADOW, WALLS } from '../lib/buildings';
import { addKayseriImagery, KAYSERI_IMAGE, KAYSERI_LAYERS } from '../lib/kayseriImagery';

const IMAGERY = 'world-imagery';

function addImagery(map: Map) {
  map.addSource(IMAGERY, {
    type: 'raster',
    tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false'],
    tileSize: 256,
    // At the Kayseri presets, z18 has newer imagery than z19.
    // Only cap raster detail, leaving the camera and vector tiles unchanged.
    maxzoom: inKayseri(map.getCenter().toArray()) ? 18 : 19,
    attribution: '<a href="https://www.arcgis.com/home/item.html?id=2a060171c43e44888911e0d89145fd0c">Esri World Imagery</a> · Maxar, Earthstar Geographics, GIS User Community',
  });
  // Keep Liberty underneath for missing tiles and road queries. Buildings,
  // labels and the car stay above the imagery, even when buildings are hidden.
  map.addLayer({
    id: IMAGERY,
    type: 'raster',
    source: IMAGERY,
    paint: { 'raster-fade-duration': 180 },
  }, firstBuildingLayer(map));
}

interface Props {
  map: Map | null;
  driving: boolean;
}

export default function MapControls({ map, driving }: Props) {
  const [satellite, setSatellite] = useState(true);
  const [recent, setRecent] = useState(true);
  const [buildings, setBuildings] = useState(true);
  const subscribe = useCallback((notify: () => void) => {
    const subscription = map?.on('moveend', notify);
    return () => subscription?.unsubscribe();
  }, [map]);
  const kayseri = useSyncExternalStore(subscribe, () =>
    !!map?.style && map.getZoom() >= 11 && inKayseri(map.getCenter().toArray()));
  const local = satellite && kayseri && recent;

  useEffect(() => {
    if (!map?.style) return;
    const listener = map.on('error', event => {
      if ('sourceId' in event && event.sourceId === KAYSERI_IMAGE) {
        setRecent(false);
        // Allow a later selection to retry the failed local image.
        for (const id of KAYSERI_LAYERS) {
          if (map.getLayer(id)) map.removeLayer(id);
        }
        if (map.getSource(KAYSERI_IMAGE)) map.removeSource(KAYSERI_IMAGE);
      }
    });
    return () => listener.unsubscribe();
  }, [map]);

  useEffect(() => {
    // The previous view may already have removed its style during navigation.
    if (!map?.style) return;
    if (local && !map.getLayer(KAYSERI_IMAGE)) addKayseriImagery(map);
    if (satellite && !local && !map.getLayer(IMAGERY)) addImagery(map);
    if (map.getLayer(IMAGERY)) {
      map.setLayoutProperty(IMAGERY, 'visibility', satellite && !local ? 'visible' : 'none');
    }
    for (const id of KAYSERI_LAYERS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', local ? 'visible' : 'none');
    }
    if (driving) {
      for (const layer of map.getStyle().layers) {
        if (layer.type === 'symbol' && layer['source-layer'] === 'poi') {
          map.setLayoutProperty(layer.id, 'visibility', satellite ? 'none' : 'visible');
        }
      }
    }
  }, [map, satellite, driving, local]);

  useEffect(() => {
    if (!map?.style) return;
    for (const id of [WALLS, ROOFS, SHADOW]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', buildings ? 'visible' : 'none');
    }
  }, [map, buildings]);

  return (
    <div className={`map-controls${driving ? ' driving' : ''}${kayseri ? ' kayseri' : ''}`}>
      <div role="group" aria-label="Harita görünümü">
        <button aria-pressed={!satellite} onClick={() => setSatellite(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16" /></svg>
          Harita
        </button>
        {kayseri && <button aria-pressed={local} onClick={() => { setSatellite(true); setRecent(true); }}
          title="Sentinel-2 · 28 Haziran 2026 · 10 m/piksel">Haziran 2026</button>}
        <button aria-pressed={satellite && !local} onClick={() => { setSatellite(true); if (kayseri) setRecent(false); }}
          title={kayseri ? 'Daha eski, yüksek çözünürlüklü uydu görüntüsü' : 'Uydu görüntüsü'}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z" /></svg>
          {kayseri ? 'Detaylı uydu' : 'Uydu'}
        </button>
      </div>
      {!driving && !kayseri && <button disabled={!map} onClick={() => {
        setSatellite(true);
        setRecent(true);
        map?.flyTo({ center: [35.49, 38.725], zoom: 12, duration: 1200 });
      }}>Kayseri’yi gör</button>}
      {driving && (
        <button aria-pressed={buildings} onClick={() => setBuildings(!buildings)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10" /></svg>
          3D Binalar · {buildings ? 'Açık' : 'Kapalı'}
        </button>
      )}
      {local && <a className="scene-credit" href="https://dataspace.copernicus.eu/data-collections/copernicus-sentinel-missions/sentinel-2"
        target="_blank" rel="noreferrer">İşlenmiş Copernicus Sentinel-2 verisi · 28 Haziran 2026 · 10 m/piksel</a>}
    </div>
  );
}
