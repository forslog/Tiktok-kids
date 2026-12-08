import { ActivityLogItem, FamilyProfile, VideoCategory } from '../types';

export const SCREEN_TIME_CATEGORIES: VideoCategory[] = [
  'Sciences',
  'Art & DIY',
  'Sport',
  'Musique',
  'Cuisine',
  'Code & Robotique',
];

export const DEFAULT_THEME_LIMIT_MINUTES = 15;

export interface ThemeScreenTimeUsage {
  category: VideoCategory;
  allowed: boolean;
  limitMinutes: number;
  watchedSeconds: number;
  watchedMinutes: number;
  remainingSeconds: number;
  remainingMinutes: number;
  exhausted: boolean;
}

export interface ScreenTimeStatus {
  totalLimitMinutes: number;
  totalWatchedSeconds: number;
  totalWatchedMinutes: number;
  remainingTotalSeconds: number;
  remainingTotalMinutes: number;
  isManualLocked: boolean;
  isBedtimeLocked: boolean;
  isTotalTimeLocked: boolean;
  isAppLocked: boolean;
  lockReason: 'manual' | 'bedtime' | 'total_time' | null;
  exhaustedCategories: VideoCategory[];
  themes: ThemeScreenTimeUsage[];
}

export function parseBedtimeMinutes(bedtimeHour: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((bedtimeHour || '').trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isPastBedtime(bedtimeHour: string, nowMs: number = Date.now()): boolean {
  const bedtimeMinutes = parseBedtimeMinutes(bedtimeHour);
  if (bedtimeMinutes === null) return false;
  const d = new Date(nowMs);
  const currentMinutes = d.getHours() * 60 + d.getMinutes();
  const morningEndMinutes = 6 * 60;
  if (bedtimeMinutes >= morningEndMinutes) {
    return currentMinutes >= bedtimeMinutes || currentMinutes < morningEndMinutes;
  }
  return currentMinutes >= bedtimeMinutes && currentMinutes < morningEndMinutes;
}

export function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function clampDurationMinutes(value: number, min = 1, max = 480): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function getThemeLimitMinutes(
  profile: FamilyProfile,
  category: VideoCategory,
): number {
  if (!profile.allowedCategories.includes(category)) {
    return 0;
  }
  const custom = profile.themeLimitsMinutes?.[category];
  if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 0) {
    return Math.min(480, Math.round(custom));
  }
  return DEFAULT_THEME_LIMIT_MINUTES;
}

export function getWatchedSecondsByTheme(
  logs: ActivityLogItem[],
  profile: FamilyProfile,
  nowMs: number = Date.now(),
  extraSecondsByCategory?: Partial<Record<VideoCategory, number>>,
): Record<VideoCategory, number> {
  const totals: Record<VideoCategory, number> = {
    Sciences: 0,
    'Art & DIY': 0,
    Sport: 0,
    Musique: 0,
    Cuisine: 0,
    'Code & Robotique': 0,
  };

  const resetThreshold = profile.limitResetAtMs || 0;

  for (const log of logs) {
    if (log.profileId !== profile.id) continue;
    if (log.action !== 'watch') continue;
    if (log.createdAtMs < resetThreshold) continue;
    if (!isSameLocalDay(log.createdAtMs, nowMs)) continue;
    if (log.category in totals) {
      totals[log.category] += Math.max(0, log.watchedSeconds);
    }
  }

  if (extraSecondsByCategory) {
    for (const cat of SCREEN_TIME_CATEGORIES) {
      const extra = extraSecondsByCategory[cat];
      if (typeof extra === 'number' && extra > 0) {
        totals[cat] += extra;
      }
    }
  }

  return totals;
}

export function computeScreenTimeStatus(
  profile: FamilyProfile,
  logs: ActivityLogItem[],
  nowMs: number = Date.now(),
  extraSecondsByCategory?: Partial<Record<VideoCategory, number>>,
): ScreenTimeStatus {
  const watchedByTheme = getWatchedSecondsByTheme(
    logs,
    profile,
    nowMs,
    extraSecondsByCategory,
  );

  let totalWatchedSeconds = 0;
  const themes: ThemeScreenTimeUsage[] = SCREEN_TIME_CATEGORIES.map((category) => {
    const allowed = profile.allowedCategories.includes(category);
    const limitMinutes = getThemeLimitMinutes(profile, category);
    const watchedSeconds = watchedByTheme[category] || 0;
    totalWatchedSeconds += watchedSeconds;

    const limitSeconds = limitMinutes * 60;
    const remainingSeconds = Math.max(0, limitSeconds - watchedSeconds);
    const exhausted =
      profile.role === 'child' &&
      (!allowed || (limitMinutes > 0 && watchedSeconds >= limitSeconds) || limitMinutes === 0);

    return {
      category,
      allowed,
      limitMinutes,
      watchedSeconds,
      watchedMinutes: Math.floor(watchedSeconds / 60),
      remainingSeconds,
      remainingMinutes: Math.ceil(remainingSeconds / 60),
      exhausted,
    };
  });

  const totalLimitMinutes = clampDurationMinutes(profile.dailyLimitMinutes || 30);
  const totalLimitSeconds = totalLimitMinutes * 60;
  const remainingTotalSeconds = Math.max(0, totalLimitSeconds - totalWatchedSeconds);
  const isManualLocked = profile.role === 'child' && Boolean(profile.manualAppLocked);
  const isBedtimeLocked =
    profile.role === 'child' && isPastBedtime(profile.bedtimeHour, nowMs);
  const isTotalTimeLocked =
    profile.role === 'child' && totalWatchedSeconds >= totalLimitSeconds;
  const isAppLocked = isManualLocked || isBedtimeLocked || isTotalTimeLocked;
  const lockReason = isManualLocked
    ? 'manual'
    : isBedtimeLocked
    ? 'bedtime'
    : isTotalTimeLocked
    ? 'total_time'
    : null;

  const exhaustedCategories = themes
    .filter((t) => t.allowed && t.exhausted)
    .map((t) => t.category);

  return {
    totalLimitMinutes,
    totalWatchedSeconds,
    totalWatchedMinutes: Math.floor(totalWatchedSeconds / 60),
    remainingTotalSeconds,
    remainingTotalMinutes: Math.ceil(remainingTotalSeconds / 60),
    isManualLocked,
    isBedtimeLocked,
    isTotalTimeLocked,
    isAppLocked,
    lockReason,
    exhaustedCategories,
    themes,
  };
}

export function formatDurationCompact(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins === 0) return `${secs} s`;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${String(secs).padStart(2, '0')} s`;
}
