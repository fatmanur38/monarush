import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'three';
import { readFileSync } from 'node:fs';
import { models, sites } from '../src/lib/billboards/model.ts';
import { artwork, creatives } from '../src/market/billboards/catalog.ts';
import { relative, pose, point, lengthMeters, halfWidth } from '../src/race/track.ts';
import district from '../public/kayseri-centre.json' with { type: 'json' };

test('approved artwork is local and the boards clear track and Kayseri buildings', () => {
  assert.equal(artwork(999), artwork(1));
  for (const { id } of creatives)
    assert.match(
      readFileSync('public' + artwork(id), 'utf8'),
      /viewBox="0 0 1024 576"/,
    );
  for (const { position, width, fraction } of sites) {
    const center = point(fraction * lengthMeters);
    for (let i = 0; i <= lengthMeters; i++) {
      const p = point(i);
      assert.ok(Math.hypot(position.x - p.x, position.y - p.y) > halfWidth + width / 2 + 1);
    }
    const { along, side } = relative(pose(position), center);
    assert.ok(Math.abs(side) > halfWidth + width / 2 + 1);
    for (const [, , , ring] of district.buildings) {
      const points = ring.map(([x, y]) =>
        relative(pose({ x, y, heading: 0 }), center),
      );
      assert.ok(
        points.every((p) => p.along < along - width * 0.26 - 0.6) ||
          points.every((p) => p.along > along + width * 0.26 + 0.6) ||
          points.every((p) => p.side < side - width * 0.46 - 0.6) ||
          points.every((p) => p.side > side + width * 0.46 + 0.6),
      );
    }
  }
});
test('fallback faces share textures, swaps reuse assets and cleanup releases resources', () => {
  let freed = 0,
    paints = 0;
  const m = models(
    () => paints++,
    () => {
      const t = new Texture();
      t.addEventListener('dispose', () => freed++);
      return t;
    },
  );
  const face = (i) => m.panels[i].face.material.map;
  const initial = face(0);
  assert.equal(initial, face(2));
  m.update([3, 3, 1]);
  assert.notEqual(initial, face(0));
  assert.equal(face(0), face(1));
  const count = paints;
  m.update([3, 3, 1]);
  assert.equal(paints, count);
  m.update([]);
  assert.equal(face(0), initial);
  m.dispose();
  assert.equal(freed, 3);
  assert.equal(m.scene.children.length, 0);
});
