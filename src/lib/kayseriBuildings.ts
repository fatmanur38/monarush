import { cityCells } from './cityCells';
import type { GeoJSONSource, Map } from 'maplibre-gl';
import type { Feature, Polygon, Position } from 'geojson';
import { scenePixel, scenePixels } from './kayseriScene';

export const FOOTPRINTS = 'kayseri-footprints';

// Wall, inset and accent colours for roofs from warm tile to cool metal.
export const PALETTES = [
  ['#efc3a3', '#dd9871', '#aa5035'],
  ['#eeddbc', '#d3b384', '#835b41'],
  ['#fcf1dc', '#ebe1d3', '#c88b6b'],
  ['#e4cb94', '#d6ae6b', '#86583e'],
  ['#d2bda9', '#b59c87', '#725547'],
  ['#faf4eb', '#dacfc4', '#786969'],
  ['#b4c2cb', '#91a6b0', '#475f71'],
  ['#e2e9ec', '#bcc9ce', '#5e778d'],
  ['#d4ddca', '#a4b6a1', '#566e64'],
];

function inside(x: number, y: number, ring: Position[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) hit = !hit;
  }
  return hit;
}

// Sample pixel centres inside the footprint, excluding courtyards. Use the
// middle brightness sample to limit the influence of trees and cast shadows.
function sampleRoof(image: ImageData, rings: Position[][]) {
  const projected = rings.map(ring => ring.map(p => scenePixel(p, image)));
  const xs = projected[0].map(p => p[0]), ys = projected[0].map(p => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const samples: number[] = [];
  const step = Math.max(1, Math.ceil(Math.max(right - left, bottom - top) / 12));
  for (let y = Math.floor(top); y < bottom; y += step) {
    for (let x = Math.floor(left); x < right; x += step) {
      if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
      if (projected.every((ring, i) => inside(x + 0.5, y + 0.5, ring) === (i === 0))) {
        samples.push(4 * (y * image.width + x));
      }
    }
  }
  if (!samples.length) {
    const x = Math.floor((left + right) / 2), y = Math.floor((top + bottom) / 2);
    if (x < 0 || x >= image.width || y < 0 || y >= image.height) return;
    samples.push(4 * (y * image.width + x));
  }
  const rgb = image.data;
  const brightness = (i: number) => rgb[i] + rgb[i + 1] + rgb[i + 2];
  samples.sort((a, b) => brightness(a) - brightness(b));
  const i = samples[Math.floor(samples.length / 2)];
  return [rgb[i], rgb[i + 1], rgb[i + 2]];
}

export function appearance(rings: Position[][], image?: ImageData) {
  const [r, g, b] = (image && sampleRoof(image, rings)) || [163, 151, 141];
  const light = (r + g + b) / 3;
  const channel = (v: number) => Math.round(Math.min(238, Math.max(45, light + (v - light) * 1.35)));
  const roof = `rgb(${channel(r)},${channel(g)},${channel(b)})`;
  // The satellite sees roofs, not side walls. Select a compatible wall finish.
  let palette = light < 158 ? 4 : 5;
  if (r - g > 26) palette = light < 87 ? 4 : light < 103 ? 0 : light < 118 ? 1 : 2;
  else if (r - b > 22) palette = light > 136 ? 2 : 3;
  else if (g > r && g > b) palette = 8;
  else if (b >= r - 10) palette = light < 135 ? 6 : 7;
  return { roof, palette };
}

export function trackBuildings(map: Map, vehicle: () => { lng: number; lat: number } | undefined, detailed = false) {
  map.addSource(FOOTPRINTS, {
    type: 'geojson', data: { type: 'FeatureCollection', features: [] },
    maxzoom: 16, tolerance: 0,
    attribution: detailed ? '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain © Mapzen</a>' : undefined,
  });
  const source = map.getSource<GeoJSONSource>(FOOTPRINTS)!;
  let image: ImageData | undefined;
  let last = map.getCenter();
  let dirty = true;
  let version = 0;
  let hasFeatures = false;

  // Use the actual camera-to-car segment, not the map centre (the camera
  // looks ahead of the vehicle). Only update feature state when it changes.
  const blocking = new Set<number>();
  let nearby: { id: number; ring: Position[]; west: number; east: number; north: number; south: number }[] = [];
  let previous = '';
  function clearSightline() {
    const car = vehicle();
    if (!car || !nearby.length) return;
    const eye = map.transform.getCameraLngLat();
    const key = [car.lng, car.lat, eye.lng, eye.lat].map(n => n.toFixed(6)).join(',');
    if (key === previous) return;
    previous = key;
    const dx = eye.lng - car.lng, dy = eye.lat - car.lat;
    const steps = Math.ceil(Math.hypot(dx * 87000, dy * 111320) / 2);
    for (const {id, ring, west, east, north, south} of nearby) {
      if (!blocking.has(id) && (east < Math.min(car.lng,eye.lng) || west > Math.max(car.lng,eye.lng) ||
        north < Math.min(car.lat,eye.lat) || south > Math.max(car.lat,eye.lat))) continue;
      let hit = false;
      for (let i = 1; i <= steps; i++) {
        if (inside(car.lng + dx*i/steps, car.lat + dy*i/steps, ring)) {
          hit = true;
          break;
        }
      }
      if (hit === blocking.has(id)) continue;
      map.setFeatureState({source: FOOTPRINTS, id}, { obstructing: hit });
      if (hit) blocking.add(id);
      else blocking.delete(id);
    }
  }

  // OpenMapTiles combines many separate buildings of equal height into a
  // single MultiPolygon. Split only the nearby pieces for per-roof styling.
  function refresh() {
    const center = map.getCenter();
    if (version !== cityCells.version) dirty = true;
    if (!dirty && center.distanceTo(last) < 140) return;
    if (!map.isSourceLoaded('openmaptiles')) return;
    dirty = false;
    version = cityCells.version;
    last = center;
    for (const id of blocking) map.removeFeatureState({ source: FOOTPRINTS, id });
    blocking.clear();
    previous = '';
    nearby = [];
    if (detailed && [-0.006,0,0.006].every(x => [-0.005,0,0.005].every(y => cityCells.covers(center.lng+x,center.lat+y)))) {
      if (hasFeatures) source.setData({type:'FeatureCollection',features:[]});
      hasFeatures=false;
      return;
    }
    const features: Feature<Polygon>[] = [];
    const tiles = map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' });
    for (const tile of tiles) {
      if ('hide_3d' in tile.properties) continue;
      const geom = tile.geometry;
      if (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon') continue;
      for (const rings of geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates) {
        const [x, y] = rings[0][0];
        if (detailed && cityCells.covers(x,y)) continue;
        if (Math.abs(x - center.lng) > 0.006 || Math.abs(y - center.lat) > 0.005) continue;
        const { roof, palette } = appearance(rings, image);
        // Retain explicit heights. For the generic 5 m value, estimate floors
        // from footprint area and use a stable position-based variation.
        const area = Math.abs(rings[0].reduce((sum, [a, b], i, points) => {
          if (!i) return sum;
          const [c, d] = points[i - 1];
          return sum + (c - x) * (b - y) - (d - y) * (a - x);
        }, 0)) * 87000 * 111320 / 2;
        const seed = Math.abs(Math.imul(Math.round(x * 1e6), 73856093) ^ Math.imul(Math.round(y * 1e6), 19349663));
        const variant = seed % 3;
        const floors = area < 75 ? 2 : area > 1200 ? 3 : (area < 240 ? 3 : 4) + Math.floor(seed / 3) % 3;
        const properties = { ...tile.properties, roof, palette, variant, estimate: floors * 3.2 };
        const id = features.length;
        if (Math.abs(x - center.lng) < 0.0036 && Math.abs(y - center.lat) < 0.0028) {
          const xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]);
          nearby.push({id, ring: rings[0], west: Math.min(...xs), east: Math.max(...xs),
            south: Math.min(...ys), north: Math.max(...ys)});
        }
        features.push({ type: 'Feature', id, geometry: { type: 'Polygon', coordinates: rings }, properties });
      }
    }
    hasFeatures=features.length>0;
    source.setData({ type: 'FeatureCollection', features });
  }

  const move = map.on('render', () => {
    refresh();
    clearSightline();
  });
  const tiles = map.on('sourcedata', event => {
    if (event.sourceId === 'openmaptiles' && event.tile) dirty = true;
  });
  let active = true;
  scenePixels().then(data => {
    if (!active) return;
    image = data;
    dirty = true;
    map.triggerRepaint();
  }).catch(() => { /* Keep the neutral finish when the mosaic is unavailable. */ });
  return () => {
    active = false;
    move.unsubscribe();
    tiles.unsubscribe();
  };
}
