import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

test('a build without the local GLB discards stale Linea geometry', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'linea-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'assets'));
  const output = join(cwd, 'assets/linea.local.json');
  writeFileSync(output, '{}');
  execFileSync(process.execPath, [resolve('scripts/prepareLinea.mjs')], {
    cwd,
  });
  assert.equal(existsSync(output), false);
});

test('the local Linea build keeps separate lenses, rolling glass and wheel geometry', () => {
  const output = 'assets/linea.local.json';
  assert.equal(existsSync(output), existsSync('assets/fiat_linea.glb'));
  if (!existsSync(output)) return;
  const parts = JSON.parse(readFileSync(output, 'utf8'));
  for (const key of ['mist', 'clear', 'window', 'wheel6', 'body26', 'body37']) {
    const [xyz, normals, indices] = parts[key].map((data) =>
      Buffer.from(data, 'base64'),
    );
    assert.equal(xyz.length, normals.length * 2);
    assert.equal(indices.length % 6, 0);
    assert.ok(indices.length > 0);
    for (let i = 0; i < indices.length; i += 2) {
      const offset = indices.readUInt16LE(i) * 6;
      assert.ok(offset + 6 <= xyz.length);
      if (key === 'mist') assert.ok(xyz.readInt16LE(offset) > 0);
      if (key === 'clear') assert.ok(xyz.readInt16LE(offset) < 0);
    }
  }
});
