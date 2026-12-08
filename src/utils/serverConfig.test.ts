import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveServerPort } from './serverConfig';

test('uses the local development port when PORT is absent', () => {
  assert.equal(resolveServerPort(undefined), 3000);
  assert.equal(resolveServerPort(''), 3000);
});

test('uses the deployment-provided PORT', () => {
  assert.equal(resolveServerPort('8080'), 8080);
  assert.equal(resolveServerPort('3001'), 3001);
});

test('rejects invalid TCP ports instead of silently binding the wrong port', () => {
  for (const value of ['abc', '0', '-1', '65536', '3000.5']) {
    assert.throws(() => resolveServerPort(value), /Invalid PORT value/);
  }
});
