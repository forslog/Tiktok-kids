import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVideoPlatformUrl } from './platformParser';

test('parses YouTube standard, shorts, and youtu.be URLs', () => {
  const yt = parseVideoPlatformUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt?.platform, 'youtube');
  assert.equal(yt?.videoId, 'dQw4w9WgXcQ');
  assert.ok(yt?.embedUrl.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));

  const shorts = parseVideoPlatformUrl('https://youtube.com/shorts/abcDEF12345');
  assert.equal(shorts?.platform, 'youtube');
  assert.equal(shorts?.videoId, 'abcDEF12345');

  const shortLink = parseVideoPlatformUrl('https://youtu.be/xyz987');
  assert.equal(shortLink?.platform, 'youtube');
  assert.equal(shortLink?.videoId, 'xyz987');
});

test('parses TikTok, Instagram, Facebook, and Snapchat URLs', () => {
  const tt = parseVideoPlatformUrl('https://www.tiktok.com/@sciencekids/video/7345678901234567890');
  assert.equal(tt?.platform, 'tiktok');
  assert.equal(tt?.videoId, '7345678901234567890');

  const short = parseVideoPlatformUrl('https://vt.tiktok.com/ZSGdxoM4D/');
  assert.equal(short?.platform, 'tiktok');
  assert.equal(short?.videoId, 'ZSGdxoM4D');

  const ig = parseVideoPlatformUrl('https://www.instagram.com/reel/C8xYz123AbC/');
  assert.equal(ig?.platform, 'instagram');
  assert.equal(ig?.videoId, 'C8xYz123AbC');

  const fb = parseVideoPlatformUrl('https://www.facebook.com/reel/1234567890123');
  assert.equal(fb?.platform, 'facebook');
  assert.equal(fb?.videoId, '1234567890123');

  const snap = parseVideoPlatformUrl('https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYc2hhcmU');
  assert.equal(snap?.platform, 'snapchat');
  assert.equal(snap?.videoId, 'W7_EDlXWTBiXAEEniNoMPwAAYc2hhcmU');
});

test('rejects invalid protocols or unsupported hosts', () => {
  assert.equal(parseVideoPlatformUrl('javascript:alert(1)'), null);
  assert.equal(parseVideoPlatformUrl('https://evil.internal.local/video/1'), null);
});
