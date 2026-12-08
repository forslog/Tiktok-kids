import { AgeBracket, FamilyProfile, SchoolLevel, VideoItem } from '../types';

export interface SchoolLevelOption {
  id: SchoolLevel;
  label: string;
  cycle: string;
  typicalAge: number;
  ageBracket: AgeBracket;
}

export const SCHOOL_LEVEL_OPTIONS: SchoolLevelOption[] = [
  { id: 'CP', label: 'CP (Cours Préparatoire)', cycle: 'Primaire · Cycle 2', typicalAge: 6, ageBracket: '6-9' },
  { id: 'CE1', label: 'CE1', cycle: 'Primaire · Cycle 2', typicalAge: 7, ageBracket: '6-9' },
  { id: 'CE2', label: 'CE2', cycle: 'Primaire · Cycle 2', typicalAge: 8, ageBracket: '6-9' },
  { id: 'CM1', label: 'CM1', cycle: 'Primaire · Cycle 3', typicalAge: 9, ageBracket: '6-9' },
  { id: 'CM2', label: 'CM2', cycle: 'Primaire · Cycle 3', typicalAge: 10, ageBracket: '10-13' },
  { id: '6e', label: '6e (Sixième)', cycle: 'Collège', typicalAge: 11, ageBracket: '10-13' },
  { id: '5e', label: '5e (Cinquième)', cycle: 'Collège', typicalAge: 12, ageBracket: '10-13' },
  { id: '4e', label: '4e (Quatrième)', cycle: 'Collège', typicalAge: 13, ageBracket: '10-13' },
  { id: '3e', label: '3e (Troisième)', cycle: 'Collège', typicalAge: 14, ageBracket: '14-17' },
  { id: '2nde', label: '2nde (Seconde)', cycle: 'Lycée', typicalAge: 15, ageBracket: '14-17' },
  { id: '1ere', label: '1ère (Première)', cycle: 'Lycée', typicalAge: 16, ageBracket: '14-17' },
  { id: 'Terminale', label: 'Terminale', cycle: 'Lycée', typicalAge: 17, ageBracket: '14-17' },
];

export const VALID_SCHOOL_LEVELS: SchoolLevel[] = SCHOOL_LEVEL_OPTIONS.map((o) => o.id);

export function isValidSchoolLevel(value: unknown): value is SchoolLevel {
  return typeof value === 'string' && VALID_SCHOOL_LEVELS.includes(value as SchoolLevel);
}

export function ageToAgeBracket(age: number): AgeBracket {
  if (!Number.isFinite(age) || age <= 9) return '6-9';
  if (age <= 13) return '10-13';
  return '14-17';
}

export function defaultSchoolLevelsForAgeBracket(bracket: AgeBracket): SchoolLevel[] {
  return SCHOOL_LEVEL_OPTIONS.filter((o) => o.ageBracket === bracket).map((o) => o.id);
}

export function inferDefaultSchoolLevelFromAge(age: number): SchoolLevel {
  const clamped = Math.max(6, Math.min(17, Math.round(age || 9)));
  const found = SCHOOL_LEVEL_OPTIONS.find((o) => o.typicalAge === clamped);
  return found ? found.id : 'CM1';
}

export function getSchoolLevelMeta(level?: SchoolLevel): SchoolLevelOption | null {
  if (!level) return null;
  return SCHOOL_LEVEL_OPTIONS.find((o) => o.id === level) || null;
}

export interface SchoolMatchResult {
  exact: boolean;
  adjacent: boolean;
  boost: number;
  badgeLabel: string | null;
}

export function evaluateSchoolCourseMatch(
  video: VideoItem,
  profile: FamilyProfile,
): SchoolMatchResult {
  const level = profile.schoolLevel;
  if (!level) {
    return { exact: false, adjacent: false, boost: 0, badgeLabel: null };
  }

  const videoLevels =
    video.schoolLevels && video.schoolLevels.length > 0
      ? video.schoolLevels
      : defaultSchoolLevelsForAgeBracket(video.ageBracket);

  if (videoLevels.includes(level)) {
    return {
      exact: true,
      adjacent: false,
      boost: video.isEducational || video.contentNature === 'educatif' ? 55 : 30,
      badgeLabel: `Cours ${level}`,
    };
  }

  const targetIdx = VALID_SCHOOL_LEVELS.indexOf(level);
  const adjacent = videoLevels.some((lv) => {
    const idx = VALID_SCHOOL_LEVELS.indexOf(lv);
    return idx >= 0 && Math.abs(idx - targetIdx) <= 1;
  });

  if (adjacent) {
    return {
      exact: false,
      adjacent: true,
      boost: 22,
      badgeLabel: `Niveau proche ${level}`,
    };
  }

  return { exact: false, adjacent: false, boost: 0, badgeLabel: null };
}
