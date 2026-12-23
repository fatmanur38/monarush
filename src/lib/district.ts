export type XY = [number, number];
export type Block = [kind: string, height: number, levels: number, ring: XY[]];
export type Street = [kind: string, name: string, lanes: number, oneWay: number, tunnel: number, points: XY[]];
export interface District {
  buildings: Block[];
  streets: Street[];
  stops: [string, string, XY][];
  parks: XY[][];
  trees: XY[];
  places: [string, XY][];
}

export const MX = 111320 * Math.cos((38.725 * Math.PI) / 180);
export const MY = 111320;
export const localXY = (lng: number, lat: number): XY => [(lng - 35.5) * MX, (lat - 38.725) * MY];
export const inCentre = (lng: number, lat: number) => lng > 35.475 && lng < 35.518 && lat > 38.717 && lat < 38.739;

export const inCentreXY = (x: number, y: number) => inCentre(35.5 + x / MX, 38.725 + y / MY);

/** Side of the squares that hold the rest of the city, in metres. */
export const CELL = 1000;
export const cellOf = (x: number, y: number) => Math.floor(x / CELL) + '_' + Math.floor(y / CELL);

let loaded: Promise<District | undefined> | undefined;
export function loadDistrict() {
  return (loaded ??= fetch(import.meta.env.BASE_URL + 'kayseri-centre.json')
    .then(async (response) => {
      if (!response.ok) throw new Error('Kayseri OSM');
      return (await response.json()) as District;
    })
    .catch(() => {
      loaded = undefined;
      return undefined;
    }));
}

export function dimensions([kind, , lanes, oneWay]: Street) {
  const main = /^(trunk|primary|motorway|secondary)/.test(kind);
  const minor = kind === 'service' || kind === 'living_street';
  const foot = kind === 'pedestrian' || kind === 'footway';
  const track = kind === 'tram';
  const count = lanes || (minor || (oneWay && !main) ? 1 : 2);
  const width = track ? 3.9 : foot ? 2 : count === 1 ? (minor ? 4 : 4.3) : count * (main ? 3.45 : 3.15) + 0.5;
  return { count, width, main, foot, track, half: width / 2 };
}

export function heightOf([kind, height, levels]: Block, area: number, avenue: boolean, seed: number) {
  if (height > 0) return height;
  if (levels > 0) return levels * 3.15 + 0.65;
  if (kind === 'mosque') return area > 220 ? 9 : 6;
  if (kind === 'roof' || kind === 'toilets' || area < 36) return 3.4;
  if (kind === 'school' || kind === 'hospital') return area > 900 ? 17 : 12;
  if (kind === 'industrial' || area > 2600) return 9;
  const apartment = kind === 'apartments';
  const floors = apartment
    ? (avenue ? 7 : area > 230 ? 5 : 4) + (seed % 3)
    : kind === 'commercial'
      ? (avenue ? 4 : 2) + (seed % 3)
      : area < 100
        ? 2
        : 3 + (seed % 3);
  return 0.65 + 3.15 * floors;
}

export function closest(x: number, y: number, a: XY, b: XY) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

export function areaOf(ring: XY[]) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return area / 2;
}

export function roadSegments(data: District) {
  const parts = [];
  for (const street of data.streets) {
    const [kind, name, , oneWay, tunnel, line] = street;
    const sizes = dimensions(street);
    let start = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i];
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
      if (len < 0.01) continue;
      const ux = dx / len,
        uy = dy / len;
      const at = (t: number, d = 0): XY => [a[0] + ux * t - uy * d, a[1] + uy * t + ux * d];
      parts.push({ a, b, kind, name, len, at, start, tunnel, oneWay, ...sizes });
      start += len;
    }
  }
  return parts;
}
export type Segment = ReturnType<typeof roadSegments>[number];
