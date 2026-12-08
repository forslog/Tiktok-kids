import { GoogleGenAI, Type } from '@google/genai';
import type {
  AgeBracket,
  ContentNature,
  LocalizedVideoText,
  PlatformId,
  SupportedLanguage,
  VideoCategory,
} from './src/types';
import { buildFallbackTranslations } from './src/utils/localization';
import { getPlatformDisplayName } from './src/utils/platformParser';

export interface AutoLocalizedMetadata {
  translations: Record<SupportedLanguage, LocalizedVideoText>;
  suggestedCategory: VideoCategory;
  suggestedContentNature: ContentNature;
  suggestedAgeBracket: AgeBracket;
  aiGenerated: boolean;
  aiError?: string;
}

const VALID_CATEGORIES: VideoCategory[] = [
  'Sciences',
  'Art & DIY',
  'Sport',
  'Musique',
  'Cuisine',
  'Code & Robotique',
];

function guessCategoryHeuristic(text: string): VideoCategory {
  const lower = text.toLowerCase();
  if (/code|robot|arduino|scratch|python|led|ia|tech/.test(lower)) {
    return 'Code & Robotique';
  }
  if (/cuisin|recette|smoothie|gâteau|cake|cook|food|bowl/.test(lower)) {
    return 'Cuisine';
  }
  if (/musi|piano|guitare|chant|rythme|beat|song/.test(lower)) {
    return 'Musique';
  }
  if (/sport|skate|foot|basket|danse|gym|vélo|ollie/.test(lower)) {
    return 'Sport';
  }
  if (/origami|dessin|peint|diy|bricol|art|papier|craft/.test(lower)) {
    return 'Art & DIY';
  }
  return 'Sciences';
}

function guessNatureHeuristic(category: VideoCategory, text: string): ContentNature {
  const lower = text.toLowerCase();
  if (/cours|science|histoire|math|expérience|archimède|tuto|learn|robot|code/.test(lower)) {
    return 'educatif';
  }
  if (category === 'Sciences' || category === 'Code & Robotique') {
    return 'educatif';
  }
  if (category === 'Sport' || category === 'Musique') {
    return 'divertissant';
  }
  return 'mixte';
}

function clampText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  const trimmed = val.trim().replace(/\s+/g, ' ');
  return (trimmed || fallback).slice(0, maxLen);
}

export async function generateMultilingualVideoMetadata(params: {
  platform: Exclude<PlatformId, 'lumiclip'>;
  canonicalUrl: string;
  rawTitle: string;
  rawDescription: string;
  creatorName: string;
}): Promise<AutoLocalizedMetadata> {
  const heuristicCategory = guessCategoryHeuristic(
    `${params.rawTitle} ${params.rawDescription} ${params.canonicalUrl}`,
  );
  const heuristicNature = guessNatureHeuristic(
    heuristicCategory,
    `${params.rawTitle} ${params.rawDescription}`,
  );
  const fallbackTranslations = buildFallbackTranslations({
    baseTitle: params.rawTitle,
    baseDescription: params.rawDescription,
    platform: params.platform,
    category: heuristicCategory,
    creatorName: params.creatorName,
  });

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      translations: fallbackTranslations,
      suggestedCategory: heuristicCategory,
      suggestedContentNature: heuristicNature,
      suggestedAgeBracket: '10-13',
      aiGenerated: false,
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const prompt = [
      'Tu es le moteur éditorial multilingue d’une plateforme vidéo sécurisée pour les moins de 18 ans (KidTok).',
      'À partir des métadonnées extraites d’un lien vidéo collé, génère automatiquement des titres et descriptions naturels, adaptés aux familles et aux mineurs, dans les 4 langues : français (fr), anglais (en), espagnol (es) et arabe (ar).',
      'Règles strictes :',
      '- Aucun lien externe, email, numéro de téléphone ou terme inapproprié pour les mineurs.',
      '- Titre clair et engageant (max 110 caractères) dans chaque langue.',
      '- Description concise et informative (1 à 2 phrases, max 240 caractères) dans chaque langue.',
      '- Classe aussi la vidéo selon une des catégories exactes et son intérêt (educatif, divertissant, mixte) et tranche d’âge (6-9, 10-13, 14-17).',
      '',
      `Plateforme source : ${getPlatformDisplayName(params.platform)}`,
      `URL canonique : ${params.canonicalUrl}`,
      `Créateur : ${params.creatorName}`,
      `Titre détecté : ${params.rawTitle}`,
      `Description détectée : ${params.rawDescription || 'Non fournie par la source'}`,
    ].join('\n');

    const localizedPairSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
      },
      required: ['title', 'description'],
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translations: {
              type: Type.OBJECT,
              properties: {
                fr: localizedPairSchema,
                en: localizedPairSchema,
                es: localizedPairSchema,
                ar: localizedPairSchema,
              },
              required: ['fr', 'en', 'es', 'ar'],
            },
            suggestedCategory: {
              type: Type.STRING,
              enum: VALID_CATEGORIES,
            },
            suggestedContentNature: {
              type: Type.STRING,
              enum: ['educatif', 'divertissant', 'mixte'],
            },
            suggestedAgeBracket: {
              type: Type.STRING,
              enum: ['6-9', '10-13', '14-17'],
            },
          },
          required: [
            'translations',
            'suggestedCategory',
            'suggestedContentNature',
            'suggestedAgeBracket',
          ],
        },
      },
    });

    const rawJson = response.text;
    if (!rawJson) {
      throw new Error('Réponse vide du modèle Gemini.');
    }

    const parsed = JSON.parse(rawJson) as {
      translations?: Partial<Record<SupportedLanguage, Partial<LocalizedVideoText>>>;
      suggestedCategory?: VideoCategory;
      suggestedContentNature?: ContentNature;
      suggestedAgeBracket?: AgeBracket;
    };

    const nextCategory = VALID_CATEGORIES.includes(
      parsed.suggestedCategory as VideoCategory,
    )
      ? (parsed.suggestedCategory as VideoCategory)
      : heuristicCategory;

    const nextNature: ContentNature =
      parsed.suggestedContentNature === 'educatif' ||
      parsed.suggestedContentNature === 'divertissant' ||
      parsed.suggestedContentNature === 'mixte'
        ? parsed.suggestedContentNature
        : heuristicNature;

    const nextAge: AgeBracket =
      parsed.suggestedAgeBracket === '6-9' ||
      parsed.suggestedAgeBracket === '10-13' ||
      parsed.suggestedAgeBracket === '14-17'
        ? parsed.suggestedAgeBracket
        : '10-13';

    const t = parsed.translations || {};
    const translations: Record<SupportedLanguage, LocalizedVideoText> = {
      fr: {
        title: clampText(t.fr?.title, fallbackTranslations.fr.title, 140),
        description: clampText(
          t.fr?.description,
          fallbackTranslations.fr.description,
          280,
        ),
      },
      en: {
        title: clampText(t.en?.title, fallbackTranslations.en.title, 140),
        description: clampText(
          t.en?.description,
          fallbackTranslations.en.description,
          280,
        ),
      },
      es: {
        title: clampText(t.es?.title, fallbackTranslations.es.title, 140),
        description: clampText(
          t.es?.description,
          fallbackTranslations.es.description,
          280,
        ),
      },
      ar: {
        title: clampText(t.ar?.title, fallbackTranslations.ar.title, 140),
        description: clampText(
          t.ar?.description,
          fallbackTranslations.ar.description,
          280,
        ),
      },
    };

    return {
      translations,
      suggestedCategory: nextCategory,
      suggestedContentNature: nextNature,
      suggestedAgeBracket: nextAge,
      aiGenerated: true,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Erreur lors de la génération multilingue Gemini.';
    return {
      translations: fallbackTranslations,
      suggestedCategory: heuristicCategory,
      suggestedContentNature: heuristicNature,
      suggestedAgeBracket: '10-13',
      aiGenerated: false,
      aiError: message,
    };
  }
}
