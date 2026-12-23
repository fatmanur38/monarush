// Build from Overpass JSON exports (out geom). Keep public geometry and
// display attributes only. Coordinates are local metres to 0.1 m precision.
import { readFileSync, writeFileSync } from 'node:fs';
import { origin, parse } from './osm.mjs';
const [base, green] = process.argv.slice(2);
const source = JSON.parse(readFileSync(base, 'utf8'));
const features = [...source.elements, ...(green ? JSON.parse(readFileSync(green, 'utf8')).elements : [])];
const { buildings, streets, stops, parks, trees, places } = parse(features);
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
