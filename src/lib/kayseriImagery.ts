import type { ExpressionSpecification, LineLayerSpecification, Map } from 'maplibre-gl';
import { firstBuildingLayer } from './buildings';
import { CORNERS, SCENE_URL } from './kayseriScene';

export const KAYSERI_IMAGE = 'kayseri-sentinel';
export const KAYSERI_LAYERS = [KAYSERI_IMAGE, 'kayseri-curb', 'kayseri-asphalt', 'kayseri-lanes'];

// MapLibre line widths are pixels. Around Kayseri, zoom 19 is 8.58 px/metre.
function roadWidth(extra: number): ExpressionSpecification {
  const metres: ExpressionSpecification = ['match', ['get', 'class'],
    ['motorway', 'trunk', 'primary'], 10, 'secondary', 8, 'tertiary', 7, 'service', 4, 6];
  return ['interpolate', ['exponential', 2], ['zoom'],
    12, ['*', 8.58 / 128, ['+', metres, extra]],
    21, ['*', 8.58 * 4, ['+', metres, extra]]];
}

export function addKayseriImagery(map: Map) {
  const before = firstBuildingLayer(map);
  map.addSource(KAYSERI_IMAGE, {
    type: 'image',
    url: SCENE_URL,
    coordinates: CORNERS,
  });
  map.addLayer({
    id: KAYSERI_IMAGE, type: 'raster', source: KAYSERI_IMAGE,
    paint: { 'raster-fade-duration': 0 },
  }, before);

  // A Sentinel pixel spans 10 m. Draw the same road network that constrains
  // driving on top of it. Widths and lane markings are visual estimates.
  const road: LineLayerSpecification = {
    id: 'kayseri-curb', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation',
    minzoom: 14,
    filter: ['all', ['==', ['geometry-type'], 'LineString'],
      ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'residential']]]],
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#dde1e5', 'line-width': roadWidth(0.8), 'line-opacity': 0.4 },
  };
  map.addLayer(road, before);
  map.addLayer({
    ...road, id: 'kayseri-asphalt',
    paint: { 'line-color': '#30363d', 'line-width': roadWidth(0), 'line-opacity': 0.62 },
  }, before);
  map.addLayer({
    ...road, id: 'kayseri-lanes', minzoom: 16,
    filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': '#f5f3e8', 'line-opacity': 0.8,
      'line-width': ['interpolate', ['exponential', 2], ['zoom'], 16, 0.2, 21, 6.4],
      'line-dasharray': [17, 23],
    },
  }, before);
}
