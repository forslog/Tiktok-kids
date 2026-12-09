import { describe, expect, it } from 'vitest';
import { resolveVideoMetadataLocally } from './localVideoResolver';

describe('resolveVideoMetadataLocally', () => {
  it('parses a YouTube URL and derives its thumbnail without network access', () => {
    const result = resolveVideoMetadataLocally('https://youtu.be/0v86Yk14rf8');
    expect(result?.platform).toBe('youtube');
    expect(result?.videoId).toBe('0v86Yk14rf8');
    expect(result?.thumbnailUrl).toContain('i.ytimg.com');
    expect(result?.translations.fr.title).toBeTruthy();
    expect(result?.aiGenerated).toBe(false);
  });

  it('extracts a supported URL from copied share text', () => {
    const result = resolveVideoMetadataLocally('Regarde cette vidéo ! https://www.instagram.com/reel/C8xYz123AbC/');
    expect(result?.platform).toBe('instagram');
    expect(result?.videoId).toBe('C8xYz123AbC');
    expect(result?.thumbnailUrl).toBe('');
  });

  it('rejects unsupported and malformed URLs', () => {
    expect(resolveVideoMetadataLocally('https://example.com/video')).toBeNull();
    expect(resolveVideoMetadataLocally('not a link')).toBeNull();
  });
});
