import {
  LocalizedVideoText,
  PlatformId,
  SupportedLanguage,
  VideoCategory,
  VideoItem,
} from '../types';
import { getPlatformDisplayName, parseVideoPlatformUrl } from './platformParser';

export const SUPPORTED_LANGUAGES: {
  code: SupportedLanguage;
  label: string;
  shortLabel: string;
  dir: 'ltr' | 'rtl';
}[] = [
  { code: 'fr', label: 'Français', shortLabel: 'FR', dir: 'ltr' },
  { code: 'en', label: 'English', shortLabel: 'EN', dir: 'ltr' },
  { code: 'es', label: 'Español', shortLabel: 'ES', dir: 'ltr' },
  { code: 'ar', label: 'العربية', shortLabel: 'AR', dir: 'rtl' },
];

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === 'fr' || value === 'en' || value === 'es' || value === 'ar';
}

export function getLocalizedVideoCopy(
  video: Pick<VideoItem, 'title' | 'description' | 'translations' | 'category' | 'platform'>,
  lang: SupportedLanguage,
): LocalizedVideoText {
  const match = video.translations?.[lang];
  if (match && match.title.trim()) {
    return {
      title: match.title.trim(),
      description:
        match.description.trim() ||
        video.description?.trim() ||
        `${video.category} · ${getPlatformDisplayName(video.platform)}`,
    };
  }

  const frFallback = video.translations?.fr;
  return {
    title: video.title || frFallback?.title || '',
    description:
      video.description?.trim() ||
      frFallback?.description?.trim() ||
      `${video.category} · ${getPlatformDisplayName(video.platform)}`,
  };
}

/**
 * Extracts the first supported video platform URL from pasted text
 * (handles share captions copied from TikTok/Instagram/YouTube/Snapchat/Facebook).
 */
function isDirectMediaUrl(candidate: string): boolean {
  try {
    const url = new URL(candidate);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      !url.username &&
      !url.password &&
      /\.(?:mp4|m4v|webm|m3u8)$/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export function extractSupportedUrlFromText(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (parseVideoPlatformUrl(trimmed) || isDirectMediaUrl(trimmed)) {
    return trimmed;
  }

  const matches = trimmed.match(/https?:\/\/[^\s<>"{}|\\^\x60]+/gi);
  if (!matches) return null;

  for (const candidate of matches) {
    const cleaned = candidate.replace(/[.,;!?)]+$/, '');
    if (parseVideoPlatformUrl(cleaned) || isDirectMediaUrl(cleaned)) {
      return cleaned;
    }
  }

  return null;
}

const CATEGORY_TRANSLATIONS: Record<
  VideoCategory,
  Record<SupportedLanguage, string>
> = {
  Sciences: {
    fr: 'Sciences',
    en: 'Science',
    es: 'Ciencias',
    ar: 'العلوم',
  },
  'Art & DIY': {
    fr: 'Art & DIY',
    en: 'Art & DIY',
    es: 'Arte y DIY',
    ar: 'الفنون والأعمال اليدوية',
  },
  Sport: {
    fr: 'Sport',
    en: 'Sports',
    es: 'Deporte',
    ar: 'الرياضة',
  },
  Musique: {
    fr: 'Musique',
    en: 'Music',
    es: 'Música',
    ar: 'الموسيقى',
  },
  Cuisine: {
    fr: 'Cuisine',
    en: 'Cooking',
    es: 'Cocina',
    ar: 'الطبخ',
  },
  'Code & Robotique': {
    fr: 'Code & Robotique',
    en: 'Coding & Robotics',
    es: 'Código y Robótica',
    ar: 'البرمجة والروبوتات',
  },
};

export function buildFallbackTranslations(params: {
  baseTitle: string;
  baseDescription?: string;
  platform: PlatformId;
  category: VideoCategory;
  creatorName: string;
}): Record<SupportedLanguage, LocalizedVideoText> {
  const cleanTitle = params.baseTitle.trim().slice(0, 140);
  const platformName = getPlatformDisplayName(params.platform);
  const baseDesc = (params.baseDescription || '').trim().slice(0, 280);

  return {
    fr: {
      title: cleanTitle,
      description:
        baseDesc ||
        `Vidéo ${CATEGORY_TRANSLATIONS[params.category].fr} sélectionnée depuis ${platformName} par ${params.creatorName}.`,
    },
    en: {
      title: `${cleanTitle} (${CATEGORY_TRANSLATIONS[params.category].en})`.slice(0, 140),
      description:
        `Family-safe ${CATEGORY_TRANSLATIONS[params.category].en} short clip from ${platformName} by ${params.creatorName}.`.slice(
          0,
          280,
        ),
    },
    es: {
      title: `${cleanTitle} (${CATEGORY_TRANSLATIONS[params.category].es})`.slice(0, 140),
      description:
        `Video corto seguro de ${CATEGORY_TRANSLATIONS[params.category].es} importado desde ${platformName} por ${params.creatorName}.`.slice(
          0,
          280,
        ),
    },
    ar: {
      title: `${cleanTitle} (${CATEGORY_TRANSLATIONS[params.category].ar})`.slice(0, 140),
      description:
        `مقطع قصير آمن للعائلة في ${CATEGORY_TRANSLATIONS[params.category].ar} من ${platformName} بواسطة ${params.creatorName}.`.slice(
          0,
          280,
        ),
    },
  };
}
