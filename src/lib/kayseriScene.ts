import { MercatorCoordinate, type ImageSourceSpecification } from 'maplibre-gl';

// The corners are the bounds of the reprojected Sentinel-2 scene, in
// clockwise order starting at the upper left.
export const SCENE_URL = import.meta.env.BASE_URL + 'kayseri-2026-06-28.jpg';
export const CORNERS: ImageSourceSpecification['coordinates'] = [
  [35.32, 38.83], [35.650005, 38.83], [35.650005, 38.619999], [35.32, 38.619999],
];

const nw = MercatorCoordinate.fromLngLat(CORNERS[0]);
const se = MercatorCoordinate.fromLngLat(CORNERS[2]);

export function scenePixel([lng, lat]: number[], image: ImageData) {
  const { x, y } = MercatorCoordinate.fromLngLat([lng, lat]);
  return [(x - nw.x) / (se.x - nw.x) * image.width, (y - nw.y) / (se.y - nw.y) * image.height];
}

// Read the local mosaic once for all Kayseri drives, including street-map mode.
let pixels: Promise<ImageData> | undefined;
export function scenePixels() {
  if (!pixels) {
    const image = new Image();
    image.src = SCENE_URL;
    pixels = image.decode().then(() => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      return data;
    }).catch(error => {
      pixels = undefined;
      throw error;
    });
  }
  return pixels;
}
