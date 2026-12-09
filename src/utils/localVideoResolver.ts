import type {
  AgeBracket,
  ContentNature,
  LocalizedVideoText,
  SupportedLanguage,
  VideoCategory,
} from '../types';
import { buildFallbackTranslations, extractSupportedUrlFromText } from './localization';
import { getPlatformDisplayName, parseVideoPlatformUrl } from './platformParser';

export interface LocalVideoMetadata {
  platform: Exclude<import('../types').PlatformId, 'lumiclip'>;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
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
  ['Code & Robotique', /code|robot|arduino|scratch|python|\bled\b|\bia\b|tech/i],
  ['Cuisine', /cuisin|recette|smoothie|gâteau|cake|cook|food|bowl/i],
  ['Musique', /musi|piano|guitare|chant|rythme|beat|song/i],
  ['Sport', /sport|skate|foot|basket|danse|gym|vélo/i],
  ['Art & DIY', /origami|dessin|peint|diy|bricol|art|papier|craft/i],
];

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

/**
 * Device-only URL parsing and conservative metadata generation.
 * Deliberately does not fetch third-party pages: browser CORS, anti-bot
 * protections and redirects make such extraction unreliable and unsafe.
 */
export function resolveVideoMetadataLocally(rawText: string): LocalVideoMetadata | null {
  const candidate = extractSupportedUrlFromText(rawText);
  if (!candidate) return null;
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
