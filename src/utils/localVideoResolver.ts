import type {
  AgeBracket,
  ContentNature,
  LocalizedVideoText,
  PlatformId,
  SupportedLanguage,
  VideoCategory,
} from '../types';
import { buildFallbackTranslations, extractSupportedUrlFromText } from './localization';
import { getPlatformDisplayName, parseVideoPlatformUrl } from './platformParser';

export type DirectMediaType = 'file' | 'hls';

export interface LocalVideoMetadata {
  platform: PlatformId;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
  playbackUrl?: string;
  playbackType?: DirectMediaType;
  title: string;
  description: string;
  translations: Record<SupportedLanguage, LocalizedVideoText>;
  suggestedCategory: VideoCategory;
  suggestedContentNature: ContentNature;
  suggestedAgeBracket: AgeBracket;
  aiGenerated: false;
  creatorName: string;
  thumbnailUrl: string;
}

const CATEGORY_KEYWORDS: Array<[VideoCategory, RegExp]> = [
  ['Code & Robotique', /code|robot|arduino|scratch|python|\\bled\\b|\\bia\\b|tech/i],
  ['Cuisine', /cuisin|recette|smoothie|gâteau|cake|cook|food|bowl/i],
  ['Musique', /musi|piano|guitare|chant|rythme|beat|song/i],
  ['Sport', /sport|skate|foot|basket|danse|gym|vélo/i],
  ['Art & DIY', /origami|dessin|peint|diy|bricol|art|papier|craft/i],
];

const DIRECT_MEDIA_EXTENSIONS: Record<string, DirectMediaType> = {
  '.mp4': 'file',
  '.m4v': 'file',
  '.webm': 'file',
  '.m3u8': 'hls',
};

function classifyLocally(text: string): { category: VideoCategory; nature: ContentNature } {
  const category = CATEGORY_KEYWORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'Sciences';
  const lower = text.toLowerCase();
  const nature: ContentNature =
    /cours|science|histoire|math|expérience|tuto|learn|robot|code/.test(lower) ||
    category === 'Sciences' ||
    category === 'Code & Robotique'
      ? 'educatif'
      : category === 'Sport' || category === 'Musique'
        ? 'divertissant'
        : 'mixte';
  return { category, nature };
}

function extractCandidateUrl(rawText: string): string | null {
  const supported = extractSupportedUrlFromText(rawText);
  if (supported) return supported;
  const match = rawText.match(/https?:\\/\\/[^\\s<>"{}|\\\\^\\x60]+/i);
  return match?.[0]?.replace(/[.,;!?)]+$/, '') ?? null;
}

function resolveDirectMediaUrl(candidate: string): {
  url: string;
  type: DirectMediaType;
  title: string;
  host: string;
} | null {
  try {
    const url = new URL(candidate);
    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.username !== '' ||
      url.password !== '' ||
      (url.port !== '' && url.port !== '80' && url.port !== '443')
    ) return null;

    const extension = Object.keys(DIRECT_MEDIA_EXTENSIONS).find((ext) =>
      url.pathname.toLowerCase().endsWith(ext),
    );
    if (!extension) return null;

    const fileName = decodeURIComponent(url.pathname.split('/').pop() || 'video')
      .replace(/\\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    return {
      url: url.toString(),
      type: DIRECT_MEDIA_EXTENSIONS[extension],
      title: (fileName || 'Vidéo importée').slice(0, 120),
      host: url.hostname.replace(/^www\\./i, ''),
    };
  } catch {
    return null;
  }
}

/**
 * Parses links on-device. Direct MP4/WebM/HLS URLs are playable in KidTok.
 * Platform share URLs remain official embeds: this client does not scrape,
 * bypass DRM, or claim that a share page is a media stream.
 */
export function resolveVideoMetadataLocally(rawText: string): LocalVideoMetadata | null {
  const candidate = extractCandidateUrl(rawText);
  if (!candidate) return null;

  const directMedia = resolveDirectMediaUrl(candidate);
  if (directMedia) {
    const platform: PlatformId = 'lumiclip';
    const creatorName = directMedia.host;
    const classification = classifyLocally(`${directMedia.title} ${candidate}`);
    const translations = buildFallbackTranslations({
      baseTitle: directMedia.title,
      baseDescription: 'Flux vidéo lu directement par le lecteur KidTok.',
      platform,
      category: classification.category,
      creatorName,
    });
    return {
      platform,
      videoId: directMedia.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 64) || 'direct-media',
      canonicalUrl: directMedia.url,
      embedUrl: '',
      playbackUrl: directMedia.url,
      playbackType: directMedia.type,
      title: directMedia.title,
      description: translations.fr.description,
      translations,
      suggestedCategory: classification.category,
      suggestedContentNature: classification.nature,
      suggestedAgeBracket: '10-13',
      aiGenerated: false,
      creatorName,
      thumbnailUrl: '',
    };
  }

  const parsed = parseVideoPlatformUrl(candidate);
  if (!parsed) return null;

  const platformName = getPlatformDisplayName(parsed.platform);
  const creatorName = platformName;
  const title = `Vidéo ${platformName} · ${parsed.videoId.slice(0, 12)}`;
  const classification = classifyLocally(`${candidate} ${parsed.videoId}`);
  const translations = buildFallbackTranslations({
    baseTitle: title,
    platform: parsed.platform,
    category: classification.category,
    creatorName,
  });

  return {
    ...parsed,
    title,
    description: translations.fr.description,
    translations,
    suggestedCategory: classification.category,
    suggestedContentNature: classification.nature,
    suggestedAgeBracket: '10-13',
    aiGenerated: false,
    creatorName,
    thumbnailUrl:
      parsed.platform === 'youtube'
        ? `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`
        : '',
  };
}
