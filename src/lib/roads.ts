import { closest, inCentre, localXY, roadSegments, type District, type Segment } from './district.ts';
import type { Map as MlMap } from 'maplibre-gl';

/**
 * Generous half-corridor width (metres) per road class. Keys cover both the
 * OpenMapTiles `class` values (motorway/trunk/primary/secondary/tertiary/minor/
 * service) and raw OSM highway values, so we work regardless of schema quirks.
 * Anything not listed (footway, path, track, rail, ferry…) is not drivable.
 */
const HALF_WIDTH: Record<string, number> = {
  motorway: 16,
  trunk: 14,
  primary: 12,
  secondary: 10,
  tertiary: 9,
  minor: 8,
  service: 6,
  motorway_link: 11,
  trunk_link: 10,
  primary_link: 9,
  secondary_link: 8,
  tertiary_link: 7,
  residential: 8,
  living_street: 7,
  unclassified: 8,
  road: 8,
  busway: 8,
  bridge: 8, // road-carrying bridge structures (common over canals/rivers)
};

const M_PER_DEG_LAT = 111_320;
/** Re-query the vector tiles once the car has moved this far from the last query. */
const REFRESH_DIST = 25;
// A 100 ms frame at 500 km/h can travel another 14 m before the next query.
const CONTACT_RADIUS = REFRESH_DIST + 14 + 1.4;

interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  half: number;
  lane?: number;
  name?: string;
}

function ptSegPoint(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return { d: Math.hypot(px - x, py - y), x, y };
}

/**
 * A local snapshot of drivable roads near the car, built from MapLibre's loaded
 * vector tiles. Geometry is projected into a flat metre frame anchored at the
 * last refresh point so distance maths is cheap and accurate over the small
 * area we care about.
 */
export class RoadNetwork {
  readonly local?: Segment[];
  constructor(data?: District) {
    if (data) this.local = roadSegments(data).filter((s) => !s.track && !s.foot);
  }
  private segs: Seg[] = [];
  private nearby: Seg[] = [];
  private originLng = 0;
  private originLat = 0;
  private mLng = M_PER_DEG_LAT;
  private mLat = M_PER_DEG_LAT;
  private srcId: string | null = null;

  private lx(lng: number) {
    return (lng - this.originLng) * this.mLng;
  }
  private ly(lat: number) {
    return (lat - this.originLat) * this.mLat;
  }

  /** Re-query roads if the car has wandered far from the last refresh point. */
  maybeRefresh(map: MlMap, lng: number, lat: number) {
    const far = Math.hypot((lng - this.originLng) * this.mLng, (lat - this.originLat) * this.mLat) > REFRESH_DIST;
    if (!far && this.segs.length) return;
    this.refresh(map, lng, lat);
  }

  refresh(map: MlMap, lng: number, lat: number) {
    if (this.local && inCentre(lng, lat)) {
      const [x, y] = localXY(lng, lat);
      const local: Seg[] = [];
      for (const s of this.local) {
        if (closest(x, y, s.a, s.b) > 100) continue;
        // Use the same width as the asphalt. Allow the tyres to touch
        // the kerb but keep most of the car inside the road.
        local.push({
          ax: s.a[0] - x,
          ay: s.a[1] - y,
          bx: s.b[0] - x,
          by: s.b[1] - y,
          name: s.name,
          half: s.half - 0.6,
          lane: s.count % 2 ? 0 : s.half / s.count,
        });
      }
      if (local.length) {
        this.commit(local, lng, lat);
        return;
      }
    }
    if (!this.srcId) {
      const sources = map.getStyle()?.sources ?? {};
      this.srcId =
        Object.keys(sources).find((id) => (sources as Record<string, { type: string }>)[id].type === 'vector') ??
        null;
    }
    if (!this.srcId) return;

    let feats;
    try {
      feats = map.querySourceFeatures(this.srcId, { sourceLayer: 'transportation' });
    } catch {
      return;
    }
    if (!feats || !feats.length) return; // tiles not loaded yet — keep any prior segments

    const mLng = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
    const segs: Seg[] = [];
    for (const f of feats) {
      const cls = f.properties?.class as string | undefined;
      const half = cls ? HALF_WIDTH[cls] : undefined;
      if (!half) continue;
      const g = f.geometry;
      const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
      for (const line of lines) {
        for (let i = 0; i + 1 < line.length; i++) {
          const a = line[i];
          const b = line[i + 1];
          const ax = (a[0] - lng) * mLng,
            ay = (a[1] - lat) * M_PER_DEG_LAT;
          const bx = (b[0] - lng) * mLng,
            by = (b[1] - lat) * M_PER_DEG_LAT;
          if (ax !== bx || ay !== by) segs.push({ ax, ay, bx, by, half: half + 1.4 });
        }
      }
    }
    if (!segs.length) return;
    this.commit(segs, lng, lat);
  }

  private commit(segs: Seg[], lng: number, lat: number) {
    this.originLng = lng;
    this.originLat = lat;
    this.mLng = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
    this.segs = segs;
    this.nearby = segs.filter(({ ax, ay, bx, by, half }) => {
      const range = CONTACT_RADIUS + half;
      return (
        Math.min(ax, bx) <= range &&
        Math.max(ax, bx) >= -range &&
        Math.min(ay, by) <= range &&
        Math.max(ay, by) >= -range
      );
    });
  }

  /** Clip to the union of road corridors. Return the outward unit normal
   * for sliding contact, including the rounded ends of cul-de-sacs. */
  edge(lng: number, lat: number) {
    const px = this.lx(lng),
      py = this.ly(lat);
    let overshoot = Infinity;
    let nx = 0,
      ny = 0;
    for (const s of this.nearby) {
      const r = ptSegPoint(px, py, s.ax, s.ay, s.bx, s.by);
      const outside = r.d - s.half;
      if (outside <= 0) return null;
      if (outside < overshoot) {
        overshoot = outside;
        nx = (px - r.x) / r.d;
        ny = (py - r.y) / r.d;
      }
    }
    if (!Number.isFinite(overshoot)) return null;
    return { lng: lng - (nx * overshoot) / this.mLng, lat: lat - (ny * overshoot) / this.mLat, nx, ny };
  }

  streetAt(lng: number, lat: number, heading: number) {
    const px = this.lx(lng),
      py = this.ly(lat);
    let best = Infinity,
      name = '';
    for (const s of this.nearby) {
      if (!s.name) continue;
      const { d } = ptSegPoint(px, py, s.ax, s.ay, s.bx, s.by);
      if (d > s.half + 0.7) continue;
      const angle = Math.atan2(s.bx - s.ax, s.by - s.ay);
      const score = d + 4 * Math.abs(Math.sin(heading - angle));
      if (score < best) {
        best = score;
        name = s.name;
      }
    }
    return name;
  }

  /** Nearest point on the network + the road's bearing there (heading, radians
   * clockwise from north). Null if no road data is loaded yet. */
  snap(lng: number, lat: number): { lng: number; lat: number; heading: number } | null {
    if (!this.segs.length) return null;
    const px = this.lx(lng);
    const py = this.ly(lat);
    let best = Infinity;
    let bx = 0;
    let by = 0;
    let seg: Seg | null = null;
    for (const s of this.segs) {
      const r = ptSegPoint(px, py, s.ax, s.ay, s.bx, s.by);
      if (r.d < best) {
        best = r.d;
        bx = r.x;
        by = r.y;
        seg = s;
      }
    }
    if (!seg) return null;
    const heading = Math.atan2(seg.bx - seg.ax, seg.by - seg.ay);
    const lane = seg.lane ?? 0;
    return {
      lng: this.originLng + (bx + lane * Math.cos(heading)) / this.mLng,
      lat: this.originLat + (by - lane * Math.sin(heading)) / this.mLat,
      heading,
    };
  }
}
