import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveVideoMetadataLocally } from './localVideoResolver';
import { extractSupportedUrlFromText } from './localization';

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


test('recognizes direct MP4 links as native KidTok playback sources', () => {
  const url = 'https://cdn.example.org/videos/science-experiment.mp4?token=abc';
  const result = resolveVideoMetadataLocally(url);
  assert.equal(result?.platform, 'lumiclip');
  assert.equal(result?.playbackType, 'file');
  assert.equal(result?.playbackUrl, url);
  assert.equal(result?.embedUrl, '');
});

test('recognizes HLS manifests as native adaptive-stream playback sources', () => {
  const url = 'https://cdn.example.org/live/lesson.m3u8?token=abc';
  const result = resolveVideoMetadataLocally(url);
  assert.equal(result?.platform, 'lumiclip');
  assert.equal(result?.playbackType, 'hls');
  assert.equal(result?.playbackUrl, url);
});

test('does not mistake an ordinary webpage for a direct media stream', () => {
  assert.equal(resolveVideoMetadataLocally('https://example.org/watch/lesson'), null);
});

test('extracts direct media URLs from copied text for one-tap import', () => {
  const url = 'https://cdn.example.org/lesson.m3u8?token=abc';
  assert.equal(extractSupportedUrlFromText(`Watch this: ${url}`), url);
});
