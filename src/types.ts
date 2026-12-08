export type PlatformId =
  | 'lumiclip'
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'snapchat';

export type AgeBracket = '6-9' | '10-13' | '14-17';

export type ContentNature = 'educatif' | 'divertissant' | 'mixte';

export type VideoCategory =
  | 'Sciences'
  | 'Art & DIY'
  | 'Sport'
  | 'Musique'
  | 'Cuisine'
  | 'Code & Robotique';

export type ModerationStatus = 'approved' | 'pending' | 'blocked';

export type FilterId =
  | 'normal'
  | 'solaire'
  | 'cinema'
  | 'pastel'
  | 'retro'
  | 'contraste'
  | 'nuit';

export type MusicTrackId =
  | 'none'
  | 'lofi_etude'
  | 'energie_pop'
  | 'acoustique_douce'
  | 'synthe_retro'
  | 'percussions_nature';

export interface VideoFilterPreset {
  id: FilterId;
  label: string;
  cssFilter: string;
}

export interface MusicTrackPreset {
  id: MusicTrackId;
  title: string;
  artist: string;
  bpm: number;
  notes: number[];
  waveform: OscillatorType;
}

export interface VideoItem {
  id: string;
  title: string;
  creatorName: string;
  platform: PlatformId;
  sourceUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
  category: VideoCategory;
  ageBracket: AgeBracket;
  durationSec: number;
  filterId: FilterId;
  musicTrackId: MusicTrackId;
  overlayText: string;
  moderationStatus: ModerationStatus;
  likesCount: number;
  viewsCount: number;
  isEducational: boolean;
  contentNature: ContentNature;
  localVideoUrl?: string;
  sceneTheme?: 'cosmos' | 'origami' | 'skate' | 'robot' | 'smoothie' | 'studio';
  createdAtMs: number;
}

export interface FamilyProfile {
  id: string;
  name: string;
  role: 'parent' | 'child';
  ageBracket: AgeBracket | '18+';
  allowedCategories: VideoCategory[];
  dailyLimitMinutes: number;
  bedtimeHour: string;
  avatarColor: string;
  approvedVideoIds: string[];
}

export interface CommentItem {
  id: string;
  videoId: string;
  authorProfileId: string;
  authorName: string;
  text: string;
  moderationStatus: 'approved' | 'blocked';
  createdAtMs: number;
}

export interface ActivityLogItem {
  id: string;
  profileId: string;
  profileName: string;
  videoId: string;
  videoTitle: string;
  category: VideoCategory;
  deviceName: string;
  watchedSeconds: number;
  completed: boolean;
  action: 'watch' | 'like' | 'comment' | 'report' | 'moderation';
  details?: string;
  createdAtMs: number;
}

export interface ConnectedDevice {
  id: string;
  deviceName: string;
  deviceType: 'desktop' | 'tablet' | 'mobile';
  lastVideoId: string;
  lastVideoTitle: string;
  lastPositionSec: number;
  lastActiveAtMs: number;
}

export interface PairingSession {
  code: string;
  profileId: string;
  profileName: string;
  qrUrl: string;
  createdAtMs: number;
  expiresAtMs: number;
  claimedDeviceName?: string;
}

export type InterfaceMode = 'child' | 'parent';

export type AppView = 'feed' | 'editor' | 'parental' | 'reports' | 'admin';
