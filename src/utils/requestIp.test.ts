import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request } from 'express';
import { resolveClientIp } from './requestIp';

test('uses Express-resolved client IP and does not trust raw forwarded headers', () => {
  const request = {
    ip: '203.0.113.10',
    socket: { remoteAddress: '127.0.0.1' },
    headers: { 'x-forwarded-for': '198.51.100.99' },
  } as unknown as Request;

  assert.equal(resolveClientIp(request), '203.0.113.10');
});

test('falls back to the socket address when Express has no client IP', () => {
  const request = {
    ip: undefined,
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as Request;

  assert.equal(resolveClientIp(request), '127.0.0.1');
});
