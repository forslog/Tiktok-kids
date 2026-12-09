import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTikTokShortUrl } from './resolveTikTokShortUrl';

test('resolves TikTok short links through validated HTTPS redirects', async () => {
  const visited: string[] = [];
  const result = await resolveTikTokShortUrl('https://vt.tiktok.com/ZSGdxoM4D/', async (input, init) => {
    visited.push(String(input));
    assert.equal(init?.redirect, 'manual');
    if (visited.length === 1) {
      return new Response(null, { status: 302, headers: { location: 'https://www.tiktok.com/@creator/video/1234567890123456789' } });
    }
    return new Response(null, { status: 200 });
  });
  assert.equal(result, 'https://www.tiktok.com/@creator/video/1234567890123456789');
  assert.equal(visited.length, 2);
});

test('rejects redirects outside TikTok and downgrade redirects', async () => {
  const external = await resolveTikTokShortUrl('https://vt.tiktok.com/abc/', async () =>
    new Response(null, { status: 302, headers: { location: 'https://example.com/steal' } }));
  assert.equal(external, null);

  const downgrade = await resolveTikTokShortUrl('https://vt.tiktok.com/abc/', async () =>
    new Response(null, { status: 302, headers: { location: 'http://www.tiktok.com/video/1' } }));
  assert.equal(downgrade, null);
});

test('rejects malformed and excessive redirect chains', async () => {
  assert.equal(await resolveTikTokShortUrl('https://example.com/a'), null);
  let calls = 0;
  const result = await resolveTikTokShortUrl('https://vt.tiktok.com/a', async () => {
    calls += 1;
    return new Response(null, { status: 302, headers: { location: `https://vt.tiktok.com/${calls}` } });
  });
  assert.equal(result, null);
  assert.equal(calls, 5);
});
