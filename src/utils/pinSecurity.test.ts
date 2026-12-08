import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashParentalPin,
  isValidPinFormat,
  resolveEffectivePinStatus,
  verifyParentalPin,
} from './pinSecurity';

test('isValidPinFormat accepts 4 to 6 digits only', () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('908172'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('12ab'), false);
});

test('hashParentalPin and verifyParentalPin validate hashed and legacy PINs', async () => {
  const hashed = await hashParentalPin('4589');
  assert.ok(hashed.startsWith('sha256:'));
  assert.equal(await verifyParentalPin('4589', hashed), true);
  assert.equal(await verifyParentalPin('0000', hashed), false);
  assert.equal(await verifyParentalPin('1234', '1234'), true);
});

test('resolveEffectivePinStatus respects unset, active, and deleted states', () => {
  assert.equal(resolveEffectivePinStatus('', undefined), 'unset');
  assert.equal(resolveEffectivePinStatus('sha256:abc', 'active'), 'active');
  assert.equal(resolveEffectivePinStatus('', 'deleted'), 'deleted');
  assert.equal(resolveEffectivePinStatus('1234', undefined), 'active');
});
