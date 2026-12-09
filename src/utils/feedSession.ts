import type { RankedVideo } from './recommendations';

/** Reorders an already-authorized feed after an explicit refresh. It never adds content. */
export function createRefreshedFeedOrder(
  videos: RankedVideo[],
  seenVideoIds: ReadonlySet<string>,
  seed: number,
): RankedVideo[] {
  if (videos.length < 2 || seed <= 0) return videos;

  const stableNoise = (id: string): number => {
    let hash = (seed | 0) ^ 0x9e3779b9;
    for (let i = 0; i < id.length; i += 1) {
      hash = Math.imul(hash ^ id.charCodeAt(i), 0x85ebca6b);
      hash ^= hash >>> 13;
    }
    return (hash >>> 0) / 0xffffffff;
  };

  return [...videos].sort((a, b) => {
    const aSeen = seenVideoIds.has(a.video.id);
    const bSeen = seenVideoIds.has(b.video.id);
    if (aSeen !== bSeen) return aSeen ? 1 : -1;

    // Keep recommendation relevance dominant; use bounded variation to avoid a static feed.
    const aScore = a.score + stableNoise(a.video.id) * 16;
    const bScore = b.score + stableNoise(b.video.id) * 16;
    return bScore - aScore || a.video.id.localeCompare(b.video.id);
  });
}
