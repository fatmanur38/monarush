// OSM API 0.6 map.json?bbox=35.4855,38.7200,35.4904,38.7239
// The city extract includes ways, but the citadel and madrasa are relations.
// Keep the surveyed geometry, including the changes in direction at each bastion.
import { readFileSync, writeFileSync } from 'node:fs';
const { elements } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const nodes = new Map(),
  ways = new Map(),
  relations = new Map();
for (const e of elements) {
  if (e.type === 'node') {
    const x = (e.lon - 35.5) * 111320 * Math.cos((38.725 * Math.PI) / 180);
    nodes.set(e.id, [Math.round(10 * x) / 10, Math.round((e.lat - 38.725) * 1113200) / 10]);
  } else if (e.type === 'way') ways.set(e.id, e.nodes);
  else relations.set(e.id, e.members);
}
function outline(id, role = 'outer') {
  const paths = relations
    .get(id)
    .filter((m) => m.role === role)
    .map((m) => ways.get(m.ref));
  const chain = paths.shift().slice();
  while (paths.length) {
    const index = paths.findIndex((p) => p[0] === chain.at(-1) || p.at(-1) === chain.at(-1));
    if (index === -1) throw new Error('Missing section of relation ' + id);
    const [p] = paths.splice(index, 1);
    chain.push(...(p[0] === chain.at(-1) ? p : p.slice().reverse()).slice(1));
  }
  if (chain[0] !== chain.at(-1)) throw new Error('Open ring ' + id);
  return chain.slice(0, -1).map((i) => nodes.get(i));
}
const way = (id) =>
  ways
    .get(id)
    .slice(0, -1)
    .map((i) => nodes.get(i));
const data = {
  attribution: '© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright',
  castle: outline(15045959),
  galleries: relations
    .get(15045959)
    .filter((m) => m.role === 'inner')
    .map((m) => way(m.ref)),
  madrasa: outline(7641697),
  courtyard: outline(7641697, 'inner'),
  monument: nodes.get(2656739307),
  sycamore: nodes.get(4097841801),
  platforms: [848861549, 848861550].map(way),
  lawn: way(255192353),
  mosque: way(127098858),
  // Footprints superseded by the castle gardens in the October aerial views.
  formerCafes: [544834868, 544834869, 544834870].map(way),
};
writeFileSync('src/lib/meydan.json', JSON.stringify(data) + '\n');
