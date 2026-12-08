import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  hashParentalPin,
  isLegacyPinHash,
  isValidPinFormat,
  verifyParentalPin,
} from './pinSecurity';

test('new PIN hashes use independent random salts', async () => {
  const first = await hashParentalPin('4829');
  const second = await hashParentalPin('4829');

  assert.match(first, /^pbkdf2-sha256\$310000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notEqual(first, second);
  assert.equal(isLegacyPinHash(first), false);
});

test('new PIN hash verifies only the correct PIN', async () => {
  const hash = await hashParentalPin('4829');

  assert.equal(await verifyParentalPin('4829', hash), true);
  assert.equal(await verifyParentalPin('1234', hash), false);
});

test('legacy SHA-256 PIN hashes remain verifiable for migration', async () => {
  const legacy = `sha256:${createHash('sha256').update('lumiclip-pin-v1:4829').digest('hex')}`;

  assert.equal(isLegacyPinHash(legacy), true);
  assert.equal(await verifyParentalPin('4829', legacy), true);
  assert.equal(await verifyParentalPin('1234', legacy), false);
});

test('historical plaintext PINs verify once and are classified for migration', async () => {
  assert.equal(isLegacyPinHash('4829'), true);
  assert.equal(await verifyParentalPin('4829', '4829'), true);
  assert.equal(await verifyParentalPin('1234', '4829'), false);
});

test('empty PIN values never verify or create a hash', async () => {
  assert.equal(await hashParentalPin(''), '');
  assert.equal(await verifyParentalPin('', '4829'), false);
});

test('PIN format accepts only four to six decimal digits', () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('123456'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('1234567'), false);
  assert.equal(isValidPinFormat('12a4'), false);
});
