import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KAYSERI_ROUTES } from '../src/cities.ts';
import { areaOf, closest, heightOf, inCentre, localXY, MY, dimensions } from '../src/lib/district.ts';
import { RoadNetwork } from '../src/lib/roads.ts';
import data from '../public/kayseri-centre.json' with { type: 'json' };
import horizon from '../src/lib/horizon.json' with { type: 'json' };

test('Kayseri presets start on their own named streets without needing vector tiles', () => {
  const network = new RoadNetwork(data);
  for (const { center, name } of KAYSERI_ROUTES) {
    assert.ok(inCentre(...center));
    network.refresh({}, ...center);
    const { lng, lat, heading } = network.snap(...center);
    assert.equal(network.streetAt(lng, lat, heading), name === 'Cumhuriyet Meydanı' ? 'Sivas Bulvarı' : name);
    assert.equal(network.edge(lng, lat), null);
    const [x, y] = localXY(...center),
      [u, v] = localXY(lng, lat);
    assert.ok(Math.hypot(x - u, y - v) < 4, name);
  }
});

test('car starts in the right lane with a kerb aligned to the rendered asphalt', () => {
  const street = [
    'primary',
    'Test',
    2,
    1,
    0,
    [
      [-50, 0],
      [50, 0],
    ],
  ];
  const network = new RoadNetwork({
    streets: [
      street,
      [
        'tram',
        '',
        0,
        0,
        0,
        [
          [-50, 6],
          [50, 6],
        ],
      ],
    ],
  });
  network.refresh({}, ...data.origin);
  const { half } = dimensions(street);
  const { lat } = network.snap(...data.origin);
  assert.ok(Math.abs((lat - data.origin[1]) * MY + half / 2) < 0.001);
  const edge = network.edge(35.5, 38.725 + 6 / MY);
  assert.ok(Math.abs((edge.lat - 38.725) * MY - (half - 0.6)) < 0.001);
});

test('height uses measured metres first, then floors, then use and size', () => {
  const ring = [
    [0, 0],
    [20, 0],
    [20, 15],
    [0, 15],
  ];
  const h = (metres, levels, kind = 'apartments') => heightOf([kind, metres, levels, ring], areaOf(ring), true, 0);
  assert.equal(areaOf(ring), 300);
  assert.equal(h(18.4, 5), 18.4);
  assert.equal(h(0, 5), 5 * 3.15 + 0.65);
  assert.ok(h(0, 0) > 21);
  assert.ok(h(0, 0, 'roof') < 4);
});

test('bundled city and terrain use the same local frame and clockwise bearings', () => {
  assert.deepEqual(localXY(...data.origin), [0, 0]);
  assert.ok(data.buildings.length > 4900);
  assert.ok(data.streets.some(([kind]) => kind === 'tram'));
  const peaks = horizon.map(([near, mid, far]) => {
    assert.ok(near <= mid && mid <= far);
    return far;
  });
  const azimuth = (360 * peaks.indexOf(Math.max(...peaks))) / peaks.length;
  assert.ok(azimuth > 188 && azimuth < 195);
});

import { plan, edge, replacedBlock } from '../src/lib/squareGeometry.ts';

test('square landmarks replace only five outdated or duplicate building footprints', () => {
  const matches = data.buildings.filter((b) => replacedBlock(b[3]));
  assert.equal(matches.length, 5);
  assert.equal(matches.filter(([kind]) => kind === 'mosque').length, 1);
  assert.equal(plan.castle.length, 81);
  assert.ok(areaOf(plan.castle) > 10000);
  assert.ok(Math.abs(areaOf(plan.madrasa)) > Math.abs(areaOf(plan.courtyard)));
  // The projecting north facade has the main portal and hanging flag.
  const [a, b] = plan.castle.slice(42, 44);
  assert.ok(a[0] > b[0] && Math.abs(edge(a, b).len - 20) < 1);
  for (const ring of [plan.castle, plan.courtyard, plan.madrasa, ...plan.galleries, ...plan.platforms]) {
    for (let i = 0; i < ring.length; i++) assert.ok(edge(ring[i], ring[(i + 1) % ring.length]).len > 0.1);
  }
});
test('both tram platforms follow the surveyed 60 m station and stay off the road', () => {
  const net = new RoadNetwork(data);
  for (const ring of plan.platforms) {
    const { len } = edge(ring[0], ring[1]);
    assert.ok(len > 59 && len < 62);
    for (const [x, y] of ring) assert.ok(net.local.every((s) => closest(x, y, s.a, s.b) > s.half));
  }
});
