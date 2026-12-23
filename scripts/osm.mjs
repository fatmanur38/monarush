// Shared reader for Overpass JSON (out geom). Local metres to 0.1 m precision.
export const origin = [35.5, 38.725];
const mx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
export const xy = (p) => [Math.round((p.lon - origin[0]) * mx * 10) / 10, Math.round((p.lat - origin[1]) * 1113200) / 10];
export function parse(features) {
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
  return { buildings, streets, stops, parks, trees, places };
}
