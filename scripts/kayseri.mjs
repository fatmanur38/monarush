// Build from Overpass JSON exports (out geom). Keep public geometry and
// display attributes only. Coordinates are local metres to 0.1 m precision.
import { readFileSync, writeFileSync } from 'node:fs';
const [base, green] = process.argv.slice(2);
const source = JSON.parse(readFileSync(base, 'utf8'));
const features = [...source.elements, ...(green ? JSON.parse(readFileSync(green, 'utf8')).elements : [])];
const origin = [35.5, 38.725];
const mx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
const xy = (p) => [Math.round((p.lon - origin[0]) * mx * 10) / 10, Math.round((p.lat - origin[1]) * 1113200) / 10];
const buildings = [],
  streets = [],
  stops = [],
  parks = [],
  trees = [],
  places = [];
const seen = new Set();
for (const e of features) {
  const t = e.tags || {};
  const key = e.type + e.id;
  if (seen.has(key)) continue;
  seen.add(key);
  const name = t.name || '';
  if (e.type === 'node') {
    if (t.natural === 'tree') trees.push(xy(e));
    else if (t.railway === 'tram_stop' || ['bus_stop', 'crossing', 'traffic_signals'].includes(t.highway)) {
      stops.push([t.railway || t.highway, name, xy(e)]);
    } else if (
      name &&
      (t.shop || ['pharmacy', 'restaurant', 'bank', 'cafe', 'bakery', 'fast_food'].includes(t.amenity))
    ) {
      places.push([name, xy(e)]);
    }
    continue;
  }
  if (!e.geometry) continue;
  const ring = e.geometry.map(xy);
  if (t.building && ring.length >= 4) {
    const h = parseFloat(t.height) || 0,
      floors = parseFloat(t['building:levels']) || 0;
    const kind = t.wikidata === 'Q20472190' ? 'kayseri_clock' : t.building;
    buildings.push([kind, h, floors, ring.slice(0, -1)]);
  } else if (
    t.railway === 'tram' ||
    /^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(residential|service|living_street|unclassified|road|pedestrian|footway)$/.test(
      t.highway,
    )
  ) {
    if (t.area === 'yes') continue;
    streets.push([
      t.railway || t.highway,
      name,
      parseInt(t.lanes) || 0,
      Number(t.oneway === 'yes' || t.junction === 'roundabout'),
      Number(t.tunnel === 'yes' || t.layer === '-1'),
      ring,
    ]);
  } else if (
    ['park', 'garden', 'recreation_ground'].includes(t.leisure) ||
    ['grass', 'forest', 'meadow', 'village_green'].includes(t.landuse) ||
    t.natural === 'wood'
  ) {
    if (ring.length >= 4 && e.nodes[0] === e.nodes.at(-1)) parks.push(ring.slice(0, -1));
  }
}
const data = {
  attribution: '© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright',
  date: source.osm3s.timestamp_osm_base,
  origin,
  buildings,
  streets,
  stops,
  parks,
  trees,
  places,
};
writeFileSync('public/kayseri-centre.json', JSON.stringify(data));
console.log(
  'Buildings, with levels, with height, streets, stops, parks, trees, places',
  buildings.length,
  buildings.filter((b) => b[2]).length,
  buildings.filter((b) => b[1]).length,
  streets.length,
  stops.length,
  parks.length,
  trees.length,
  places.length,
);
