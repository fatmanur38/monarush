import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import district from '../public/kayseri-centre.json' with { type: 'json' };
import { cleanPath, clears, limits } from '../server/route.mjs';
import { trackHash } from '../server/chaos.mjs';
import { createGameServer } from '../server/index.mjs';
import { RoadNetwork } from '../src/lib/roads.ts';
import { Obstacles } from '../src/lib/obstacles.ts';
import { boulevard } from '../src/lib/boulevard.ts';
import { closest, roadSegments } from '../src/lib/district.ts';
import { StreetMesh } from '../src/lib/streetMesh.ts';
import { RoomClient } from '../src/lib/multiplayer.ts';
import { Network } from '../src/race/network.ts';
import { RoadGraph, simplify } from '../src/race/roadGraph.ts';
import { customCourse, guide, pose, standard } from '../src/race/track.ts';
import { planFor } from '../src/race/strategy/model.ts';

const graph = new RoadGraph(district);
const taps = [[-1000, -300], [-700, 60], [-300, 60]];
const { path } = graph.route(taps);
const drawn = { path, name: 'Deneme' };

test('the standard track keeps the hash that the contract knows', () => {
  assert.equal(standard.trackHash, trackHash);
  assert.equal(customCourse(undefined), undefined);
  assert.deepEqual(standard.slots.map((s) => s.slotId), Array.from({ length: 12 }, (_, i) => i + 3));
});

test('only sensible paths are accepted, and cleaning is repeatable', () => {
  const clean = cleanPath(path);
  assert.deepEqual(cleanPath(clean), clean);
  assert.ok(cleanPath([[0, 0], [300, 0]]));
  for (const bad of [
    null, 'x', [], [[0, 0]], [[0, 0], [100, 0]], [[0, 0], [limits.east + 1, 0]], [[0, 0], ['300', 0]],
    [[0, 0], [NaN, 5]], [[0, 0], [300, 0, 1]], [[0, 0], [400, 0], [100, 0]],
    [[-2000, 0], [1400, 0]], Array.from({ length: 201 }, (_, i) => [i * 2, 0]),
  ]) assert.equal(cleanPath(bad), null, JSON.stringify(bad)?.slice(0, 60));
  assert.equal(simplify([[0, 0], [5, 0.1], [10, 0]], 0.35).length, 2);
});

test('tracks between random places follow open streets with room for the arches', () => {
  const roads = new RoadNetwork(district), obstacles = new Obstacles(roads, district);
  const segments = roadSegments(district);
  let seed = 11, made = 0;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const a = [-1500 + random() * 2400, -500 + random() * 1200], turn = random() * 6.28;
    const found = graph.route([a, [a[0] + Math.sin(turn) * 700, a[1] + Math.cos(turn) * 700]]);
    const course = found && customCourse({ path: found.path, name: graph.name(found.path) });
    if (!course) continue;
    made++;
    assert.ok(JSON.stringify(course.path).length < 3000, 'fits in one message');
    assert.ok(course.marks.every((d, k) => !k || d - course.marks[k - 1] > 25), String(course.marks));
    assert.ok(new Set(course.rows).size === 4 && course.rows[0] > 0 && course.rows[3] < course.gates.length - 1);
    let drawnAt;
    for (const p of [...Array.from({ length: 10 }, (_, k) => course.grid(k)), ...Array.from({ length: course.length / 4 }, (_, k) => course.at(20 + k * 4))]) {
      // Kerbside cars and trees too, on every fourth track.
      if (i % 4 === 0 && !(drawnAt && Math.hypot(p.x - drawnAt.x, p.y - drawnAt.y) < 40)) {
        drawnAt = p;
        const props = new StreetMesh();
        const near = segments.filter((s) => closest(p.x, p.y, s.a, s.b) < 200);
        for (const _ of boulevard(district, near, [p.x, p.y], new StreetMesh(), props));
        obstacles.setProps(props.solids);
      } else if (i % 4) obstacles.setProps([]);
      const { lng, lat, heading } = pose(p);
      roads.maybeRefresh(null, lng, lat);
      obstacles.maybeRefresh(null, lng, lat);
      assert.ok(!roads.edge(lng, lat));
      assert.equal(obstacles.resolve(lng, lat, heading), null, `track ${i} at ${p.x}, ${p.y}`);
    }
  }
  assert.ok(made > 20, String(made));
});

test('a cut corner still clears a gate on a drawn track, but not from another street', () => {
  const course = customCourse(drawn), at = (along, side) => ({ along, side });
  assert.ok(clears(at(-3, 12), at(4, 12), course));
  assert.ok(clears(at(2, 20), at(2, 11), course));
  assert.ok(!clears(at(-3, 17), at(4, 17), course));
  assert.ok(!clears(at(-9, 0), at(-2, 0), course));
  assert.ok(!clears(at(-3, 6), at(4, 6), standard));
  assert.ok(!clears(at(2, 8), at(2, 3), standard));
});

test('the arrow points along the road, not across the block', () => {
  const course = customCourse({ path: [[0, 0], [0, 200], [200, 200]], name: '' });
  const s = pose({ x: 0, y: 120, heading: 0 });
  const next = course.marks.findIndex((d) => d > 200);
  const { angle, distance } = guide(course, s, next);
  assert.ok(Math.abs(angle) < 0.01);
  assert.ok(Math.abs(distance - (course.marks[next] - 120)) < 3);
});

test('two players race a drawn track from the first arch to the last', async (t) => {
  const { server, multiplayer } = createGameServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const previous = [globalThis.window, globalThis.WebSocket];
  globalThis.window = { location: { href: 'http://127.0.0.1:' + server.address().port } };
  globalThis.WebSocket = WebSocket;
  const until = async (fn) => {
    for (let i = 0; i < 300; i++) {
      if (fn()) return;
      await delay(20);
    }
    throw Error(String(fn));
  };
  const start = { ...pose(standard.gates[0]), speed: 0, wheelAngle: 0, braking: false };
  const make = (name, mode = 'local') => {
    const client = new RoomClient();
    client.updateLocal(start);
    const link = new Network(client, mode, name);
    t.after(() => {
      link.close();
      client.leave();
    });
    return link;
  };
  t.after(() => {
    multiplayer.close();
    server.close();
    [globalThis.window, globalThis.WebSocket] = previous;
  });

  const broken = make('x');
  broken.client.create('x', 'local', { path: [[0, 0], [1, 1]], name: 'x' });
  await until(() => broken.client.getSnapshot().error);
  assert.match(broken.client.getSnapshot().error, /Pist geçersiz/);

  const links = [make('a'), make('b')];
  const [a, b] = links;
  a.client.create('a', 'local', drawn);
  await until(() => a.lobby);
  b.client.join('b', a.client.getSnapshot().room, 'local');
  await until(() => links.every((l) => l.count === 2));
  for (const l of links) {
    assert.ok(l.course.custom && l.course.name === 'Deneme');
    assert.equal(l.course.trackHash, customCourse(drawn).trackHash);
    l.prepare(true, planFor());
  }
  await until(() => a.lobby.players.every((p) => p.ready));
  a.lock();
  await until(() => links.every((l) => l.read().layout));
  const { course } = b;
  let done = 0;
  a.client.listenRace((p) => {
    if (p.type === 'race:progress' && p.done) done++;
  });
  const cars = links.map((l) => ({ ...l.client.getLocal() }));
  const sessions = links.map((l, i) => l.session(l.read().layout, cars[i]));
  await until(() => a.lobby.phase === 'racing');
  for (let d = course.marks[0]; d < course.marks.at(-1) + 5; d += 9) {
    links.forEach((l, i) => l.client.updateLocal({ ...cars[i], ...pose(course.at(d, i ? 1.15 : -1.15)), speed: 80 }));
    await delay(100);
  }
  await until(() => links.every((l) => l.read().results));
  assert.ok(a.read().results.every((r) => r.elapsedMs > 0 && !r.dnf), JSON.stringify(a.read().results));
  for (const s of sessions) assert.equal(s.read().next, course.gates.length);
  assert.equal(done, 2);
  // A rematch keeps the track.
  a.send('rematch');
  await until(() => links.every((l) => l.lobby.roundId === 1));
  assert.equal(b.course.trackHash, course.trackHash);
});
