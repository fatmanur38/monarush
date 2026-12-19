import type { ExpressionSpecification, Map } from 'maplibre-gl';

export const WALLS = 'building-3d';
export const ROOFS = 'building-roofs';

// A repeating two-storey facade. The window frames and recessed glazing are
// drawn once per map and shared by every building in the vector tiles.
function facade() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8deca';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 64) {
    ctx.fillStyle = '#b5a692';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = '#fff5e5';
    ctx.fillRect(0, y + 3, 256, 2);
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = x === 128 ? '#b79a81' : '#d2c4af';
      ctx.fillRect(x + 6, y + 6, 52, 56);
      ctx.fillStyle = '#faf1e2';
      ctx.fillRect(x + 12, y + 13, 40, 35);
      ctx.fillStyle = '#293a48';
      ctx.fillRect(x + 14, y + 15, 36, 31);
      ctx.fillStyle = (x === 0) === (y === 0) ? '#658095' : '#526b7b';
      ctx.fillRect(x + 15, y + 19, 34, 25);
      ctx.fillStyle = '#f9f2e6';
      ctx.fillRect(x + 31, y + 15, 2, 31);
      ctx.fillRect(x + 10, y + 46, 44, 3);
      ctx.fillStyle = '#968575';
      ctx.fillRect(x + 10, y + 49, 44, 3);
    }
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function setupBuildings(map: Map, kayseri: boolean) {
  const layer = map.getStyle().layers.find(l => l.id === WALLS);
  if (layer?.type !== 'fill-extrusion') return;
  const raw: ExpressionSpecification = ['to-number', ['get', 'render_height'], 0];
  const base: ExpressionSpecification = ['to-number', ['get', 'render_min_height'], 0];
  // Many Kayseri footprints share the generic 5 m height. Use a stylized
  // four-storey estimate there, preserving the other supplied heights.
  const height: ExpressionSpecification = ['case',
    ['all', ['==', base, 0], ['==', raw, 5]], kayseri ? 13 : 5,
    ['>', raw, base], raw, ['+', base, 10],
  ];
  const image = facade();
  map.addImage('facade-19', image, { pixelRatio: 5 });
  map.addImage('facade-20', image, { pixelRatio: 2.5 });
  map.setPaintProperty(WALLS, 'fill-extrusion-height', height);
  map.setPaintProperty(WALLS, 'fill-extrusion-base', base);
  map.setPaintProperty(WALLS, 'fill-extrusion-opacity', 1);
  map.setPaintProperty(WALLS, 'fill-extrusion-pattern',
    ['step', ['zoom'], 'facade-19', 20, 'facade-20']);
  // Cover the top of the patterned walls with a solid roof and a narrow lip.
  map.addLayer({
    ...layer, id: ROOFS,
    paint: {
      'fill-extrusion-base': height,
      'fill-extrusion-height': ['+', height, 0.35],
      'fill-extrusion-color': ['step', raw, '#a39a8e', 5, '#b97759', 10, '#ae8068', 20, '#89919a'],
    },
  }, WALLS);
}
