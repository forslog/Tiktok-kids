import { PlatformId } from '../types';

export interface ParsedPlatformVideo {
  platform: Exclude<PlatformId, 'lumiclip'>;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
}

const ALLOWED_HOST_SUFFIXES: Record<Exclude<PlatformId, 'lumiclip'>, string[]> = {
  youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  tiktok: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.watch'],
  snapchat: ['snapchat.com'],
};

function matchesDomain(hostname: string, domain: string): boolean {
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  return clean === domain || clean.endsWith(`.${domain}`);
}

export function detectPlatformFromHost(hostname: string): Exclude<PlatformId, 'lumiclip'> | null {
  const platforms = Object.keys(ALLOWED_HOST_SUFFIXES) as Exclude<PlatformId, 'lumiclip'>[];
  for (const platform of platforms) {
    if (ALLOWED_HOST_SUFFIXES[platform].some((d) => matchesDomain(hostname, d))) {
      return platform;
    }
  }
  return null;
}

export function parseVideoPlatformUrl(rawUrl: string): ParsedPlatformVideo | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    (parsed.port !== '' && parsed.port !== '80' && parsed.port !== '443')
  ) {
    return null;
  }

  const platform = detectPlatformFromHost(parsed.hostname);
  if (!platform) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);

  if (platform === 'youtube') {
    let videoId = '';
    if (matchesDomain(parsed.hostname, 'youtu.be')) {
      videoId = segments[0] || '';
    } else if (segments[0] === 'shorts' || segments[0] === 'embed') {
      videoId = segments[1] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) return null;
    return {
      platform: 'youtube',
      videoId: cleanId,
      canonicalUrl: `https://www.youtube.com/watch?v=${cleanId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1`,
    };
  }

  if (platform === 'tiktok') {
    const videoIndex = segments.indexOf('video');
    let videoId = videoIndex >= 0 ? segments[videoIndex + 1] || '' : segments[0] || '';
    videoId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!videoId) return null;
    return {
      platform: 'tiktok',
      videoId,
      canonicalUrl: parsed.toString(),
      embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
    };
  }

  if (platform === 'instagram') {
    const typeSeg = segments[0];
    const shortcode = (segments[1] || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!shortcode || (typeSeg !== 'reel' && typeSeg !== 'reels' && typeSeg !== 'p')) {
      return null;
    }
    return {
      platform: 'instagram',
      videoId: shortcode,
      canonicalUrl: `https://www.instagram.com/reel/${shortcode}/`,
      embedUrl: `https://www.instagram.com/reel/${shortcode}/embed`,
    };
  }

  if (platform === 'facebook') {
    const canonicalUrl = parsed.toString();
    const idCandidate =
      segments[segments.length - 1]?.replace(/[^a-zA-Z0-9_-]/g, '') || 'fb-video';
    return {
      platform: 'facebook',
      videoId: idCandidate,
      canonicalUrl,
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(canonicalUrl)}&show_text=false`,
    };
  }

  if (platform === 'snapchat') {
    const idCandidate =
      segments[segments.length - 1]?.replace(/[^a-zA-Z0-9_-]/g, '') || '';
    if (!idCandidate) return null;
    const canonicalUrl = parsed.toString();
    return {
      platform: 'snapchat',
      videoId: idCandidate,
      canonicalUrl,
      embedUrl: `https://www.snapchat.com/spotlight/${idCandidate}/embed`,
    };
  }

  return null;
}

export function getPlatformDisplayName(platform: PlatformId): string {
  switch (platform) {
    case 'lumiclip':
      return 'KidTok Studio';
    case 'youtube':
      return 'YouTube';
    case 'tiktok':
      return 'TikTok';
    case 'instagram':
      return 'Instagram';
    case 'facebook':
      return 'Facebook';
    case 'snapchat':
      return 'Snapchat';
  }
}
