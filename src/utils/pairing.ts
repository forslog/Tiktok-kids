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


/**
 * Pairing is currently local-session only. This validator prevents stale,
 * guessed, replayed or URL-injected codes from changing the active profile.
 * It does not authenticate a remote device or grant Firestore access.
 */
export function getPairingClaimError(
  session: PairingSession | null,
  code: string,
  nowMs = Date.now(),
): string | null {
  if (!session) {
    return 'Aucune session parent active sur cet appareil. La liaison distante entre appareils n’est pas encore disponible.';
  }
  if (session.claimedDeviceName) {
    return 'Ce code a déjà été utilisé. Générez un nouveau code depuis l’espace parent.';
  }
  if (!Number.isFinite(session.expiresAtMs) || nowMs >= session.expiresAtMs) {
    return 'Ce code a expiré. Générez un nouveau QR Code depuis l’espace parent.';
  }
  if (session.code !== code.trim().toUpperCase()) {
    return 'Code invalide. Vérifiez le code affiché dans l’espace parent.';
  }
  return null;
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
