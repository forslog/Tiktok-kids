import { AgeBracket, ModerationStatus } from '../types';

const BLOCKED_KEYWORDS = [
  'violence',
  'arme',
  'drogue',
  'alcool',
  'casino',
  'pari',
  'stupide',
  'idiot',
  'nul',
  'haine',
  'insulte',
  'harcelement',
  'harcèlement',
  'sexe',
  'porn',
  'adulte',
  'sang',
  'bagarre',
  'suicide',
  'scam',
  'arnaque',
];

const URL_REGEX = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|fr|net|org|io|gg|tv)\b)/i;
const PHONE_REGEX = /(\+?\d[\d\s.-]{7,}\d)/;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/i;

export interface TextModerationResult {
  allowed: boolean;
  reason?: string;
  flaggedTerms: string[];
}

export function normalizeTextForCheck(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function moderateText(rawText: string): TextModerationResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      allowed: false,
      reason: 'Le texte ne peut pas être vide.',
      flaggedTerms: [],
    };
  }

  if (trimmed.length > 240) {
    return {
      allowed: false,
      reason: 'Le message dépasse la limite de 240 caractères.',
      flaggedTerms: [],
    };
  }

  if (EMAIL_REGEX.test(trimmed) || PHONE_REGEX.test(trimmed)) {
    return {
      allowed: false,
      reason: 'Le partage de coordonnées personnelles (e-mail ou téléphone) est interdit.',
      flaggedTerms: ['donnee-personnelle'],
    };
  }

  if (URL_REGEX.test(trimmed)) {
    return {
      allowed: false,
      reason: 'Les liens externes sont bloqués pour la sécurité des moins de 18 ans.',
      flaggedTerms: ['lien-externe'],
    };
  }

  const normalized = normalizeTextForCheck(trimmed);
  const flaggedTerms = BLOCKED_KEYWORDS.filter((word) => {
    const cleanWord = normalizeTextForCheck(word);
    const pattern = new RegExp(`\\b${cleanWord}\\b`, 'i');
    return pattern.test(normalized);
  });

  if (flaggedTerms.length > 0) {
    return {
      allowed: false,
      reason: `Contenu bloqué par la modération automatique (${flaggedTerms.join(', ')}).`,
      flaggedTerms,
    };
  }

  return { allowed: true, flaggedTerms: [] };
}

export interface VideoSubmissionInput {
  title: string;
  overlayText?: string;
  durationSec: number;
  ageBracket: AgeBracket;
  authorRole: 'parent' | 'child';
}

export interface VideoModerationResult {
  accepted: boolean;
  status: ModerationStatus;
  reason?: string;
}

export function moderateVideoSubmission(
  input: VideoSubmissionInput,
): VideoModerationResult {
  const titleCheck = moderateText(input.title);
  if (!titleCheck.allowed) {
    return {
      accepted: false,
      status: 'blocked',
      reason: titleCheck.reason,
    };
  }

  if (input.overlayText && input.overlayText.trim().length > 0) {
    const overlayCheck = moderateText(input.overlayText);
    if (!overlayCheck.allowed) {
      return {
        accepted: false,
        status: 'blocked',
        reason: overlayCheck.reason,
      };
    }
  }

  if (!Number.isFinite(input.durationSec) || input.durationSec < 3 || input.durationSec > 60) {
    return {
      accepted: false,
      status: 'blocked',
      reason: 'La durée d’une courte vidéo doit être comprise entre 3 et 60 secondes.',
    };
  }

  if (input.authorRole === 'child') {
    return {
      accepted: true,
      status: 'pending',
      reason: 'Vidéo enregistrée : en attente de validation parentale avant publication.',
    };
  }

  return {
    accepted: true,
    status: 'approved',
  };
}
