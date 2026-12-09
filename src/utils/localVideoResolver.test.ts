import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveVideoMetadataLocally } from './localVideoResolver';

test('parses a YouTube URL and derives its thumbnail without network access', () => {
  const result = resolveVideoMetadataLocally('https://youtu.be/0v86Yk14rf8');
  assert.equal(result?.platform, 'youtube');
  assert.equal(result?.videoId, '0v86Yk14rf8');
  assert.match(result?.thumbnailUrl ?? '', /i\.ytimg\.com/);
  assert.ok(result?.translations.fr.title);
  assert.equal(result?.aiGenerated, false);
});

test('extracts a supported URL from copied share text', () => {
  const result = resolveVideoMetadataLocally('Regarde cette vidéo ! https://www.instagram.com/reel/C8xYz123AbC/');
  assert.equal(result?.platform, 'instagram');
  assert.equal(result?.videoId, 'C8xYz123AbC');
  assert.equal(result?.thumbnailUrl, '');
});

test('rejects unsupported and malformed URLs', () => {
  assert.equal(resolveVideoMetadataLocally('https://example.com/video'), null);
  assert.equal(resolveVideoMetadataLocally('not a link'), null);
});
