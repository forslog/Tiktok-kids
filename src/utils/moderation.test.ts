import test from 'node:test';
import assert from 'node:assert/strict';
import { moderateText, moderateVideoSubmission } from './moderation';

test('moderateText allows positive youth-safe comments', () => {
  const res = moderateText('Super expérience de chimie, merci pour le tuto !');
  assert.equal(res.allowed, true);
  assert.equal(res.flaggedTerms.length, 0);
});

test('moderateText blocks external URLs and personal contact details', () => {
  const urlRes = moderateText('Regarde ça sur https://exemple-inconnu.com');
  assert.equal(urlRes.allowed, false);
  assert.ok(urlRes.flaggedTerms.includes('lien-externe'));

  const emailRes = moderateText('Écris moi à test@example.com');
  assert.equal(emailRes.allowed, false);
  assert.ok(emailRes.flaggedTerms.includes('donnee-personnelle'));
});

test('moderateText blocks unsafe keywords even with accents', () => {
  const res = moderateText('Arrête le harcèlement en ligne');
  assert.equal(res.allowed, false);
  assert.ok(res.flaggedTerms.length > 0);
});

test('moderateVideoSubmission puts child submissions into pending parental approval', () => {
  const res = moderateVideoSubmission({
    title: 'Mon robot Lego qui avance',
    overlayText: 'Atelier du mercredi',
    durationSec: 25,
    ageBracket: '6-9',
    authorRole: 'child',
  });
  assert.equal(res.accepted, true);
  assert.equal(res.status, 'pending');
});

test('moderateVideoSubmission rejects videos over 60 seconds', () => {
  const res = moderateVideoSubmission({
    title: 'Documentaire long',
    durationSec: 95,
    ageBracket: '10-13',
    authorRole: 'parent',
  });
  assert.equal(res.accepted, false);
  assert.equal(res.status, 'blocked');
});
