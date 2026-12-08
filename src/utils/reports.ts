import { ActivityLogItem, VideoCategory } from '../types';

export interface CategoryBreakdownItem {
  category: VideoCategory;
  minutes: number;
  watchCount: number;
  percentage: number;
}

export interface ActivitySummary {
  totalWatchMinutes: number;
  totalViews: number;
  completionRatePct: number;
  moderationBlocksCount: number;
  reportsCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function computeActivitySummary(
  logs: ActivityLogItem[],
  profileId?: string,
): ActivitySummary {
  const scoped = profileId && profileId !== 'all'
    ? logs.filter((l) => l.profileId === profileId)
    : logs;

  const watchLogs = scoped.filter((l) => l.action === 'watch');
  const totalSeconds = watchLogs.reduce((sum, l) => sum + l.watchedSeconds, 0);
  const completedCount = watchLogs.filter((l) => l.completed).length;

  const byCategory = new Map<VideoCategory, { seconds: number; count: number }>();
  for (const log of watchLogs) {
    const prev = byCategory.get(log.category) || { seconds: 0, count: 0 };
    byCategory.set(log.category, {
      seconds: prev.seconds + log.watchedSeconds,
      count: prev.count + 1,
    });
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(byCategory.entries())
    .map(([category, stats]) => ({
      category,
      minutes: Math.round((stats.seconds / 60) * 10) / 10,
      watchCount: stats.count,
      percentage: totalSeconds > 0 ? Math.round((stats.seconds / totalSeconds) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  return {
    totalWatchMinutes: Math.round((totalSeconds / 60) * 10) / 10,
    totalViews: watchLogs.length,
    completionRatePct:
      watchLogs.length > 0 ? Math.round((completedCount / watchLogs.length) * 100) : 0,
    moderationBlocksCount: scoped.filter((l) => l.action === 'moderation').length,
    reportsCount: scoped.filter((l) => l.action === 'report').length,
    categoryBreakdown,
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportActivityCsv(logs: ActivityLogItem[]): string {
  const headers = [
    'Date',
    'Profil',
    'Action',
    'Titre Vidéo',
    'Catégorie',
    'Appareil',
    'Durée (s)',
    'Terminé',
  ];

  const rows = logs.map((log) => [
    new Date(log.createdAtMs).toISOString(),
    log.profileName,
    log.action,
    log.videoTitle,
    log.category,
    log.deviceName,
    log.watchedSeconds,
    log.completed ? 'Oui' : 'Non',
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');
}
