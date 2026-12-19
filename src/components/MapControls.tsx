import { useEffect, useState } from 'react';
import type { Map } from 'maplibre-gl';
import { inKayseri } from '../cities';
import { RIDE_ZOOM, SATELLITE_ZOOM } from '../lib/style';
import { ROOFS, WALLS } from '../lib/buildings';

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
  }, map.getLayer(ROOFS) ? ROOFS : WALLS);
}

interface Props {
  map: Map | null;
  driving: boolean;
}

export default function MapControls({ map, driving }: Props) {
  const [satellite, setSatellite] = useState(true);
  const [buildings, setBuildings] = useState(true);

  useEffect(() => {
    // The previous view may already have removed its style during navigation.
    if (!map?.style) return;
    if (satellite && !map.getLayer(IMAGERY)) addImagery(map);
    if (map.getLayer(IMAGERY)) {
      map.setLayoutProperty(IMAGERY, 'visibility', satellite ? 'visible' : 'none');
    }
    if (driving) {
      map.setZoom(satellite ? SATELLITE_ZOOM : RIDE_ZOOM);
      for (const layer of map.getStyle().layers) {
        if (layer.type === 'symbol' && layer['source-layer'] === 'poi') {
          map.setLayoutProperty(layer.id, 'visibility', satellite ? 'none' : 'visible');
        }
      }
    }
  }, [map, satellite, driving]);

  useEffect(() => {
    if (!map?.style) return;
    for (const id of [WALLS, ROOFS]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', buildings ? 'visible' : 'none');
    }
  }, [map, buildings]);

  return (
    <div className={driving ? 'map-controls driving' : 'map-controls'}>
      <div role="group" aria-label="Harita görünümü">
        <button aria-pressed={!satellite} onClick={() => setSatellite(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16" /></svg>
          Harita
        </button>
        <button aria-pressed={satellite} onClick={() => setSatellite(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z" /></svg>
          Uydu
        </button>
      </div>
      {driving && (
        <button aria-pressed={buildings} onClick={() => setBuildings(!buildings)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10" /></svg>
          3D Binalar · {buildings ? 'Açık' : 'Kapalı'}
        </button>
      )}
    </div>
  );
}
