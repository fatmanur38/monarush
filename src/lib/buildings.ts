import type { ExpressionSpecification, FillExtrusionLayerSpecification, Map } from 'maplibre-gl';
import { FOOTPRINTS, PALETTES, trackBuildings } from './kayseriBuildings';

export const WALLS = 'building-3d';
export const ROOFS = 'building-roofs';
export const SHADOW = 'building-shadow';

export function firstBuildingLayer(map: Map) {
  return map.getLayer(SHADOW) ? SHADOW : map.getLayer(ROOFS) ? ROOFS : WALLS;
}

// Two storeys, four bays. Reuse the small textures across all visible blocks.
function facade([wall, panel, trim]: string[], variant: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  rect(wall, 0, 0, 256, 128);
  for (let y = 0; y < 128; y += 64) {
    rect(panel, 0, y, 256, 4);
    rect('#ffffff80', 0, y + 4, 256, 2);
    for (let x = 0; x < 256; x += 64) {
      const balcony = variant === 1 && x % 128 === 0;
      const inset = variant === 2 ? 9 : 14;
      const width = 64 - inset * 2;
      const height = balcony ? 44 : 33;
      if (variant === 2) {
        rect(trim, x, y + 10, 64, 39);
        rect(wall, x + 2, y, 4, 64);
      } else if (variant === 1) {
        if (balcony) rect(trim, x + 4, y, 56, 64);
      } else {
        rect(x === 128 ? trim : panel, x + 4, y, 56, 64);
      }
      rect('#fff8ea', x + inset, y + 13, width, height);
      rect('#253443', x + inset + 2, y + 15, width - 4, height - 4);
      rect((x === 0) === (y === 0) ? '#698499' : '#475f70', x + inset + 3, y + 18, width - 6, height - 8);
      if (x === y || x === 192) rect('#ede5d6bb', x + inset + 3, y + 16, width - 6, x === y ? 12 : 6);
      rect('#e6e4dd', x + 31, y + 14, 2, height - 1);
      if (balcony) {
        rect('#273746aa', x + 4, y + 42, 56, 15);
        for (let j = 6; j < 64; j += 8) rect('#394654', x + j, y + 42, 2, 15);
        rect('#f8eee1', x + 4, y + 41, 56, 2);
      }
      rect('#fff6e9', x + inset - 3, y + 13 + height, width + 6, 3);
      rect('#0003', x + inset - 3, y + 16 + height, width + 6, 3);
    }
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function setupBuildings(map: Map, kayseri: boolean, vehicle: () => { lng: number; lat: number } | undefined, detailed = false) {
  const layers = map.getStyle().layers;
  const index = layers.findIndex(l => l.id === WALLS);
  const layer = layers[index];
  if (layer?.type !== 'fill-extrusion') return;
  const cleanup = kayseri ? trackBuildings(map, vehicle, detailed) : undefined;
  const source = kayseri ? { source: FOOTPRINTS } : {
    source: layer.source, 'source-layer': layer['source-layer'], filter: layer.filter,
  };
  const raw: ExpressionSpecification = ['to-number', ['get', 'render_height'], 0];
  const base: ExpressionSpecification = ['to-number', ['get', 'render_min_height'], 0];
  const height: ExpressionSpecification = ['case',
    ['all', ['==', base, 0], ['==', raw, 5]], kayseri ? ['get', 'estimate'] : 5,
    ['>', raw, base], raw, ['+', base, 10],
  ];
  // A zero-height footprint lets the orbit camera see past the obstruction.
  const visibleHeight = (h: ExpressionSpecification): ExpressionSpecification => kayseri
    ? ['case', ['boolean', ['feature-state', 'obstructing'], false], 0, h]
    : h;
  const palettes = kayseri ? PALETTES : [['#e8deca', '#d2c4af', '#b79a81']];
  palettes.forEach((colors, i) => {
    for (let variant = 0; variant < (kayseri ? 3 : 1); variant++) {
      const image = facade(colors, variant);
      map.addImage(`wall-${i}-${variant}-19`, image, { pixelRatio: 5 });
      map.addImage(`wall-${i}-${variant}-20`, image, { pixelRatio: 1.3 });
      map.addImage(`wall-${i}-${variant}-21`, image, { pixelRatio: 0.65 });
      map.addImage(`wall-${i}-${variant}-22`, image, { pixelRatio: 0.325 });
    }
  });
  const pattern = (zoom: number): ExpressionSpecification | string => kayseri
    ? ['concat', 'wall-', ['get', 'palette'], '-', ['get', 'variant'], '-', String(zoom)]
    : `wall-0-0-${zoom}`;
  const walls: FillExtrusionLayerSpecification = {
    ...source, type: 'fill-extrusion', id: WALLS, minzoom: layer.minzoom,
    paint: {
      'fill-extrusion-base': visibleHeight(base),
      'fill-extrusion-height': visibleHeight(height),
      'fill-extrusion-pattern': ['step', ['zoom'], pattern(19), 20, pattern(20), 21, pattern(21), 22, pattern(22)],
    },
  };
  map.removeLayer(WALLS);
  map.addLayer(walls, layers[index + 1]?.id);
  map.addLayer({
    ...walls, id: ROOFS,
    paint: {
      'fill-extrusion-base': visibleHeight(height),
      'fill-extrusion-height': visibleHeight(['+', height, 0.35]),
      'fill-extrusion-color': kayseri ? ['get', 'roof']
        : ['step', raw, '#a39a8e', 5, '#b97759', 10, '#ae8068', 20, '#89919a'],
    },
  }, WALLS);
  if (kayseri) {
    map.addLayer({
      id: SHADOW, type: 'fill', source: FOOTPRINTS,
      paint: {
        'fill-color': '#171827',
        'fill-opacity': 0.28,
        'fill-translate': ['interpolate', ['exponential', 2], ['zoom'], 18, ['literal', [14, -9]], 21, ['literal', [112, -72]]],
      },
    }, ROOFS);
  }
  return cleanup;
}
