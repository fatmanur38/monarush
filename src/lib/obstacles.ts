import type { Map as MlMap } from 'maplibre-gl';
import { cityCells } from './cityCells.ts';
import { areaOf, MX, MY, type Block, type District, type XY } from './district.ts';
import type { RoadNetwork } from './roads.ts';
import { pose, type Pos } from '../race/track.ts';
import { sites } from './billboards/model.ts';
import { edge, plan, replacedBlock } from './squareGeometry.ts';

const M_PER_DEG_LAT = 111_320;
const RADIUS = 0.9; // half the car's width
const AXLES = [1.35, 0, -1.35]; // three circles cover the 4.5 m body
const MAX_MOVE = 0.8; // below RADIUS, so a thin fence cannot be skipped
const REFRESH_DIST = 25;
const RANGE = 60;
const TILE_REFRESH_DIST = 140;
const TILE_RANGE = 260;

/** Outer ring first, then courtyards. Longitude and latitude. */
interface Solid {
  rings: XY[][];
  west: number;
  east: number;
  south: number;
  north: number;
}
/** The same solid in metres around the last refresh point. */
interface Wall extends Solid {
  /** A street runs through it. */
  crossed: boolean;
  /** Street furniture never reaches onto the asphalt. */
  prop: boolean;
}

function bounded(rings: XY[][]): Solid {
  let west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity;
  for (const [x, y] of rings[0]) {
    west = Math.min(west, x);
    east = Math.max(east, x);
    south = Math.min(south, y);
    north = Math.max(north, y);
  }
  return { rings, west, east, south, north };
}

function box(a: XY, b: XY, depth: number): XY[] {
  const { at, len } = edge(a, b);
  return [at(0, -depth / 2), at(len, -depth / 2), at(len, depth / 2), at(0, depth / 2)];
}

const toLngLat = ([x, y]: XY): XY => [35.5 + x / MX, 38.725 + y / MY];

const blocks = (buildings: Block[]) =>
  buildings
    .filter(([, , , ring]) => Math.abs(areaOf(ring)) >= 3)
    .map(([, , , ring]) => bounded([ring.map(toLngLat)]));

/** Two square posts, `spread` either side of a point on the course. */
function posts(p: Pos, turn: number, spread: number, size: number): Solid[] {
  const { lng, lat } = pose(p);
  const mLng = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  const c = Math.cos(turn),
    s = Math.sin(turn),
    r = size / 2;
  return [-spread, spread].map((x) =>
    bounded([
      [[x - r, -r], [x + r, -r], [x + r, r], [x - r, r]].map(([u, v]): XY => [
        lng + (u * c - v * s) / mLng,
        lat + (u * s + v * c) / M_PER_DEG_LAT,
      ]),
    ]),
  );
}

/** Closed structures drawn by landmarks.ts and meydan.ts in place of OSM blocks. */
function squareSolids(): XY[][][] {
  const [mx, my] = plan.monument;
  return [
    [plan.castle],
    [plan.mosque],
    [plan.madrasa, plan.courtyard],
    [box([mx - 3.6, my], [mx + 3.6, my], 6.9)],
    [box([-1103.1, -335.6], [-1152.9, -336.5], 2.4)], // parked tram
    [box([-1090.55, -291], [-1087.45, -291], 4)], // lift
    ...[[-1070, -354], [-1106, -286], [-1030, -254]].map(([x, y]) => [box([x - 2.8, y], [x + 2.8, y], 9)]),
  ];
}

/** Solid buildings, street furniture and parked cars near the car. The open
 * ground beside the road is drivable. */
export class Obstacles {
  private local: Solid[] = [];
  private tiles: Solid[] = [];
  private props: Solid[] = [];
  private boards: Solid[] = [];
  private gates: Solid[] = [];
  private near: Wall[] = [];
  private roads: RoadNetwork;
  private centre: Solid[] = [];
  private version = 0;
  private hasLocal: boolean;
  private lng = Infinity;
  private lat = Infinity;
  private mLng = M_PER_DEG_LAT;
  private tileLng = Infinity;
  private tileLat = Infinity;
  private tileTime = -Infinity;
  private tilesPending = true;

  constructor(roads: RoadNetwork, data?: District) {
    this.roads = roads;
    this.hasLocal = !!data;
    if (!data) return;
    this.centre = [
      ...blocks(data.buildings.filter(([, , , ring]) => !replacedBlock(ring))),
      ...squareSolids().map((solid) => bounded(solid.map((ring) => ring.map(toLngLat)))),
    ];
    this.local = this.centre;
    this.boards = sites.flatMap(({ position, width }) =>
      posts(position, -position.heading - 0.47, width * 0.21, 0.95),
    );
  }

  /** Footprints of the scenery on screen, in the district's local metres. */
  setProps(rings: XY[][]) {
    this.props = rings.map((ring) => bounded([ring.map(toLngLat)]));
    this.lat = Infinity;
  }

  /** Posts of the race arches still standing. */
  setGates(gates: Pos[]) {
    this.gates = gates.flatMap((p) => posts(p, -p.heading, 5.18, 0.47));
    this.lat = Infinity;
  }

  maybeRefresh(map: MlMap | null, lng: number, lat: number, now = performance.now()) {
    const mLng = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
    const moved = (x: number, y: number) => Math.hypot((lng - x) * mLng, (lat - y) * M_PER_DEG_LAT);
    const margin = 0.004;
    const covered =
      this.hasLocal &&
      [-margin, 0, margin].every((x) => [-margin, 0, margin].every((y) => cityCells.covers(lng + x, lat + y)));
    let changed = false;
    if (this.hasLocal && this.version !== cityCells.version) {
      this.version = cityCells.version;
      this.local = [...this.centre, ...cityCells.parts.flatMap(({ data }) => blocks(data.buildings))];
      // Drop tile buildings that a new cell now draws itself.
      this.tiles = this.tiles.filter(({ rings }) => !cityCells.covers(...rings[0][0]));
      changed = true;
    }
    if (
      map &&
      !covered &&
      (!(moved(this.tileLng, this.tileLat) < TILE_REFRESH_DIST) || (this.tilesPending && now - this.tileTime > 1000))
    ) {
      this.queryTiles(map, lng, lat, mLng);
      this.tileTime = now;
      changed = true;
    }
    if (!changed && moved(this.lng, this.lat) < REFRESH_DIST) return;
    this.lng = lng;
    this.lat = lat;
    this.mLng = mLng;
    this.near = [];
    const dx = RANGE / mLng,
      dy = RANGE / M_PER_DEG_LAT;
    // Buildings come last, so furniture can never press the car into one.
    for (const list of [this.props, this.boards, this.gates, this.local, this.tiles]) {
      const building = list === this.local || list === this.tiles;
      for (const s of list) {
        if (s.west > lng + dx || s.east < lng - dx || s.south > lat + dy || s.north < lat - dy) continue;
        const rings = s.rings.map((ring) =>
          ring.map(([x, y]): XY => [(x - lng) * mLng, (y - lat) * M_PER_DEG_LAT]),
        );
        this.near.push({ ...bounded(rings), crossed: building && this.roads.crosses(s.rings), prop: list === this.props });
      }
    }
  }

  private queryTiles(map: MlMap, lng: number, lat: number, mLng: number) {
    this.tileLng = lng;
    this.tileLat = lat;
    this.tilesPending = true;
    const id = this.roads.source(map);
    if (!id) return;
    let features;
    try {
      features = map.querySourceFeatures(id, { sourceLayer: 'building' });
      this.tilesPending = !map.isSourceLoaded(id);
    } catch {
      return;
    }
    const dx = TILE_RANGE / mLng,
      dy = TILE_RANGE / M_PER_DEG_LAT;
    this.tiles = [];
    for (const { geometry: g, properties } of features) {
      // Upper storeys and bridges leave room for a car underneath.
      if ('hide_3d' in properties || Number(properties.render_min_height) > 2.5) continue;
      const polygons = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const rings of polygons) {
        const [x, y] = rings[0][0];
        if (this.hasLocal && cityCells.covers(x, y)) continue;
        const s = bounded(rings as XY[][]);
        if (s.west > lng + dx || s.east < lng - dx || s.south > lat + dy || s.north < lat - dy) continue;
        this.tiles.push(s);
      }
    }
  }

  /** Move the car by a step in degrees. Returns the contact normal, if any. */
  advance(s: { lng: number; lat: number; heading: number }, east: number, north: number) {
    const parts = Math.max(1, Math.ceil(Math.hypot(east * this.mLng, north * M_PER_DEG_LAT) / MAX_MOVE));
    for (let i = 0; i < parts; i++) {
      s.lng += east / parts;
      s.lat += north / parts;
      const hit = this.resolve(s.lng, s.lat, s.heading);
      if (!hit) continue;
      s.lng = hit.lng;
      s.lat = hit.lat;
      return hit;
    }
    return null;
  }

  /** Move the car out of anything solid it touches. The unit normal points into the wall. */
  resolve(lng: number, lat: number, heading: number) {
    let x = (lng - this.lng) * this.mLng,
      y = (lat - this.lat) * M_PER_DEG_LAT;
    const east = Math.sin(heading),
      north = Math.cos(heading);
    let nx = 0,
      ny = 0;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const offset of AXLES) {
        for (const wall of this.near) {
          const push = this.overlap(wall, x + east * offset, y + north * offset);
          if (!push) continue;
          x += push[0];
          y += push[1];
          nx -= push[0];
          ny -= push[1];
          moved = true;
        }
      }
      if (!moved) break;
    }
    const size = Math.hypot(nx, ny);
    if (size < 1e-9) return null;
    return {
      lng: this.lng + x / this.mLng,
      lat: this.lat + y / M_PER_DEG_LAT,
      nx: nx / size,
      ny: ny / size,
    };
  }

  private overlap(wall: Wall, x: number, y: number): XY | null {
    if (x < wall.west - RADIUS || x > wall.east + RADIUS || y < wall.south - RADIUS || y > wall.north + RADIUS)
      return null;
    let best = Infinity,
      px = 0,
      py = 0,
      ex = 0,
      ey = 0,
      inside = false;
    for (const ring of wall.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j],
          [bx, by] = ring[i];
        const dx = bx - ax,
          dy = by - ay,
          l2 = dx * dx + dy * dy;
        if (!l2) continue;
        if (ay > y !== by > y && x < ax + (dx * (y - ay)) / dy) inside = !inside;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
        const qx = ax + t * dx - x,
          qy = ay + t * dy - y,
          d = Math.hypot(qx, qy);
        if (d < best) {
          best = d;
          px = qx;
          py = qy;
          ex = dx;
          ey = dy;
        }
      }
    }
    if (!inside && best >= RADIUS) return null;
    if (wall.prop && !this.roads.edge(this.lng + x / this.mLng, this.lat + y / M_PER_DEG_LAT)) return null;
    const depth = inside ? best + RADIUS : RADIUS - best;
    // Some mapped streets pass under or through a building. Keep them open.
    if (wall.crossed) {
      const lng = this.lng + x / this.mLng,
        lat = this.lat + y / M_PER_DEG_LAT;
      const road = this.roads.edge(lng, lat);
      if (!road) return null;
      const back: XY = [(road.lng - lng) * this.mLng, (road.lat - lat) * M_PER_DEG_LAT];
      if (Math.hypot(...back) < depth) return back;
    }
    if (best < 1e-6) {
      // Exactly on the wall: leave along its normal, towards the open side.
      const len = Math.hypot(ex, ey);
      const n: XY = [(-ey / len) * RADIUS, (ex / len) * RADIUS];
      return contains(wall.rings, x + n[0] * 0.01, y + n[1] * 0.01) ? [-n[0], -n[1]] : n;
    }
    const k = (inside ? depth : -depth) / best;
    return [px * k, py * k];
  }
}

function contains(rings: XY[][], x: number, y: number) {
  let hit = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j],
        [bx, by] = ring[i];
      if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) hit = !hit;
    }
  return hit;
}
