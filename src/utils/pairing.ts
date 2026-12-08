import { ContentNature, PairingSession, VideoCategory } from '../types';

export function generatePairingCode(seed = Date.now()): string {
  const num = Math.abs(Math.floor(seed % 9000)) + 1000;
  return `LUMI-${num}`;
}

export function buildPairingSession(
  origin: string,
  profileId: string,
  profileName: string,
  now = Date.now(),
): PairingSession {
  const code = generatePairingCode(now);
  const cleanOrigin = origin.replace(/\/+$/, '');
  const qrUrl = `${cleanOrigin}/?pair=${encodeURIComponent(code)}&profile=${encodeURIComponent(profileId)}`;
  return {
    code,
    profileId,
    profileName,
    qrUrl,
    createdAtMs: now,
    expiresAtMs: now + 15 * 60 * 1000,
  };
}

export interface ParsedPairingInput {
  code: string;
  profileId?: string;
}

export function parsePairingInput(raw: string): ParsedPairingInput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^LUMI-\d{4}$/i.test(trimmed)) {
    return { code: trimmed.toUpperCase() };
  }

  try {
    const url = new URL(trimmed);
    const pairParam = url.searchParams.get('pair');
    const profileParam = url.searchParams.get('profile') || undefined;
    if (pairParam && /^LUMI-\d{4}$/i.test(pairParam.trim())) {
      return {
        code: pairParam.trim().toUpperCase(),
        profileId: profileParam,
      };
    }
  } catch {
    return null;
  }

  return null;
}

const EDUCATIONAL_KEYWORDS = [
  'science',
  'expérience',
  'math',
  'histoire',
  'planète',
  'robot',
  'code',
  'origami',
  'tuto',
  'apprendre',
  'archimède',
  'cuisine',
  'recette',
];

export function suggestContentNature(
  category: VideoCategory,
  title: string,
): ContentNature {
  const lower = title.toLowerCase();
  const hasEduKeyword = EDUCATIONAL_KEYWORDS.some((kw) => lower.includes(kw));

  if (category === 'Sciences' || category === 'Code & Robotique') {
    return 'educatif';
  }
  if (category === 'Art & DIY' || category === 'Cuisine') {
    return hasEduKeyword ? 'educatif' : 'mixte';
  }
  if (hasEduKeyword) {
    return 'mixte';
  }
  return 'divertissant';
}
