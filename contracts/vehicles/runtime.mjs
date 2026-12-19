import { padHex } from 'viem';
import assert from 'node:assert/strict';

// VehicleGarage's sole immutable is the constructor's recipient.
export function checkRuntime(artifact, recipient, code) {
  const { object, immutableReferences } = artifact.deployedBytecode;
  const groups = Object.values(immutableReferences);
  assert.equal(groups.length, 1);
  assert.ok(groups[0].length);
  let expected = object;
  for (const { start, length } of groups[0]) {
    assert.equal(length, 32);
    const offset = 2 + start * 2;
    expected =
      expected.slice(0, offset) +
      padHex(recipient, { size: length }).slice(2) +
      expected.slice(offset + length * 2);
  }
  assert.equal(code, expected.toLowerCase());
}
