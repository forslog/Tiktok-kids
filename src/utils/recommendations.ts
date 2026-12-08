import {
  ActivityLogItem,
  AgeBracket,
  ContentNature,
  FamilyProfile,
  VideoCategory,
  VideoItem,
} from '../types';

const AGE_RANK: Record<AgeBracket | '18+', number> = {
  '6-9': 1,
  '10-13': 2,
  '14-17': 3,
  '18+': 4,
};

export interface RankedVideo {
  video: VideoItem;
  score: number;
  reason: string;
}

export function isAgeAllowed(
  videoAge: AgeBracket,
  profileAge: AgeBracket | '18+',
): boolean {
  return AGE_RANK[videoAge] <= AGE_RANK[profileAge];
}

export function matchesContentNature(
  video: VideoItem,
  interestFilter: 'all' | Exclude<ContentNature, 'mixte'>,
): boolean {
  if (interestFilter === 'all') return true;
  if (video.contentNature === 'mixte') return true;
  return video.contentNature === interestFilter;
}

export function rankVideosForProfile(
  videos: VideoItem[],
  profile: FamilyProfile,
  strictWhitelistMode: boolean,
  activityLogs: ActivityLogItem[],
  interestFilter: 'all' | Exclude<ContentNature, 'mixte'> = 'all',
): RankedVideo[] {
  const categoryAffinity = new Map<VideoCategory, number>();
  const watchedIds = new Set<string>();

  for (const log of activityLogs) {
    if (log.profileId !== profile.id) continue;
    if (log.action === 'watch' || log.action === 'like') {
      watchedIds.add(log.videoId);
      const boost = log.completed ? 12 : log.action === 'like' ? 15 : 5;
      categoryAffinity.set(
        log.category,
        (categoryAffinity.get(log.category) || 0) + boost,
      );
    }
  }

  const eligible = videos.filter((video) => {
    if (video.moderationStatus !== 'approved') return false;
    if (!matchesContentNature(video, interestFilter)) return false;

    if (profile.role === 'child') {
      if (!isAgeAllowed(video.ageBracket, profile.ageBracket)) {
        return false;
      }
      if (strictWhitelistMode && !profile.approvedVideoIds.includes(video.id)) {
        return false;
      }
      if (
        !strictWhitelistMode &&
        profile.allowedCategories.length > 0 &&
        !profile.allowedCategories.includes(video.category)
      ) {
        return false;
      }
    }

    return true;
  });

  const ranked = eligible.map((video) => {
    let score = 0;
    let reason = `Adapté ${video.ageBracket} ans · ${video.category}`;

    if (profile.approvedVideoIds.includes(video.id)) {
      score += 40;
      reason = `Sélection parentale · ${video.category}`;
    }

    if (profile.allowedCategories.includes(video.category)) {
      score += 25;
    }

    const affinity = categoryAffinity.get(video.category) || 0;
    score += Math.min(affinity, 45);
    if (affinity >= 12 && !profile.approvedVideoIds.includes(video.id)) {
      reason = `Basé sur vos goûts en ${video.category}`;
    }

    if (video.isEducational || video.contentNature === 'educatif') {
      score += 18;
    }

    const engagementRatio =
      video.viewsCount > 0 ? Math.min((video.likesCount / video.viewsCount) * 100, 20) : 5;
    score += engagementRatio;

    if (!watchedIds.has(video.id)) {
      score += 15;
    }

    return {
      video,
      score: Math.round(score * 10) / 10,
      reason,
    };
  });

  ranked.sort((a, b) => b.score - a.score || b.video.createdAtMs - a.video.createdAtMs);
  return ranked;
}
