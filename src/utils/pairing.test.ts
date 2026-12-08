import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPairingSession,
  parsePairingInput,
  suggestContentNature,
} from './pairing';

test('buildPairingSession generates valid QR URL and 15-min expiry', () => {
  const session = buildPairingSession(
    'https://lumiclip.app/',
    'child-leo',
    'Léo (9 ans)',
    1700000001234,
  );
  assert.match(session.code, /^LUMI-\d{4}$/);
  assert.ok(session.qrUrl.includes(`pair=${session.code}`));
  assert.ok(session.qrUrl.includes('profile=child-leo'));
  assert.equal(session.expiresAtMs - session.createdAtMs, 15 * 60 * 1000);
});

test('parsePairingInput handles both short codes and full QR URLs', () => {
  const byCode = parsePairingInput('lumi-4829');
  assert.deepEqual(byCode, { code: 'LUMI-4829' });

  const byUrl = parsePairingInput(
    'https://lumiclip.app/?pair=LUMI-4829&profile=child-leo',
  );
  assert.deepEqual(byUrl, { code: 'LUMI-4829', profileId: 'child-leo' });

  assert.equal(parsePairingInput('invalid-code'), null);
});

test('suggestContentNature classifies educational vs entertaining videos', () => {
  assert.equal(
    suggestContentNature('Sciences', 'Le système solaire'),
    'educatif',
  );
  assert.equal(
    suggestContentNature('Sport', 'Session skatepark été'),
    'divertissant',
  );
  assert.equal(
    suggestContentNature('Sport', 'Apprendre le roller en sécurité'),
    'mixte',
  );
});
