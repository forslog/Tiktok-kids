import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Flag,
  Heart,
  Home,
  Languages,
  Lock,
  MessageCircle,
  MessageSquareHeart,
  MonitorSmartphone,
  Music,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import kidtokAppIcon from '../assets/images/kidtok_app_icon_1796740860058.jpg';
import {
  ALL_CATEGORIES,
  CONTENT_NATURE_LABEL,
  MUSIC_TRACKS,
  VIDEO_FILTERS,
} from '../data/presets';
import {
  ActivityLogItem,
  CommentItem,
  ConnectedDevice,
  ContentNature,
  FamilyProfile,
  FilterId,
  SupportedLanguage,
  VideoCategory,
  VideoItem,
} from '../types';
import { musicEngine } from '../utils/audioEngine';
import { getLocalizedVideoCopy, SUPPORTED_LANGUAGES } from '../utils/localization';
import { moderateText } from '../utils/moderation';
import { getPlatformDisplayName } from '../utils/platformParser';
import { matchesContentNature, RankedVideo } from '../utils/recommendations';
import { createRefreshedFeedOrder } from '../utils/feedSession';
import {
  computeScreenTimeStatus,
  formatDurationCompact,
} from '../utils/screenTimeLimits';
import { DiscoverLearningHub } from './DiscoverLearningHub';
import { VideoEditorView } from './VideoEditorView';

export type ChildTab = 'home' | 'discover' | 'create' | 'inbox' | 'profile';

interface ChildTikTokShellProps {
  rankedVideos: RankedVideo[];
  allVideos: VideoItem[];
  activeProfile: FamilyProfile;
  strictWhitelistMode: boolean;
  comments: CommentItem[];
  devices: ConnectedDevice[];
  activityLogs: ActivityLogItem[];
  dailyWatchLogs: ActivityLogItem[];
  likedVideoIds: string[];
  savedVideoIds: string[];
  followedCreators: string[];
  interestFilter: 'all' | Exclude<ContentNature, 'mixte'>;
  displayLanguage: SupportedLanguage;
  pairingBannerMsg: string | null;
  onChangeInterestFilter: (filter: 'all' | Exclude<ContentNature, 'mixte'>) => void;
  onChangeDisplayLanguage: (lang: SupportedLanguage) => void;
  onToggleLike: (video: VideoItem) => void;
  onToggleSave: (videoId: string) => void;
  onToggleFollow: (creatorName: string) => void;
  onAddComment: (video: VideoItem, text: string, blockedReason?: string) => void;
  onReportVideo: (video: VideoItem) => void;
  onLogWatch: (video: VideoItem, seconds: number, completed: boolean) => void;
  onLogStudyActivity?: (entry: {
    resourceId: string;
    title: string;
    category: VideoCategory;
    durationSec: number;
    completed: boolean;
    details?: string;
  }) => void;
  onSyncDevicePosition: (video: VideoItem, positionSec: number) => void;
  onRefreshVideos: () => Promise<boolean>;
  onPublishVideo: (video: VideoItem) => void;
  onOpenParentMode: () => void;
  onOpenPairingModal: () => void;
  onOpenProfileModal: () => void;
}

const QUICK_REACTIONS = [
  'Super explication !',
  'Très instructif',
  'J’essaie aujourd’hui',
];

function toHandle(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `@${cleaned || 'kidtok'}`;
}

function getInitials(name: string): string {
  const clean = name.replace(/\(.*?\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (clean || name).slice(0, 2).toUpperCase();
}

export const ChildTikTokShell: React.FC<ChildTikTokShellProps> = ({
  rankedVideos,
  allVideos,
  activeProfile,
  strictWhitelistMode,
  comments,
  devices,
  activityLogs,
  dailyWatchLogs,
  likedVideoIds,
  savedVideoIds,
  followedCreators,
  interestFilter,
  displayLanguage,
  pairingBannerMsg,
  onChangeInterestFilter,
  onChangeDisplayLanguage,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onAddComment,
  onReportVideo,
  onLogWatch,
  onLogStudyActivity,
  onSyncDevicePosition,
  onRefreshVideos,
  onPublishVideo,
  onOpenParentMode,
  onOpenPairingModal,
  onOpenProfileModal,
}) => {
  const [childTab, setChildTab] = useState<ChildTab>('home');
  const [profileSubTab, setProfileSubTab] = useState<'created' | 'saved' | 'liked'>('saved');
  const [selectedCategory, setSelectedCategory] = useState<'all' | VideoCategory>('all');
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [musicMuted, setMusicMuted] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [previewFilterId, setPreviewFilterId] = useState<FilterId | null>(null);
  const [showFiltersTray, setShowFiltersTray] = useState(false);
  const [showCommentsDrawer, setShowCommentsDrawer] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showEmbedFrame, setShowEmbedFrame] = useState(false);
  const [likeBurst, setLikeBurst] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [reportConfirmId, setReportConfirmId] = useState<string | null>(null);
  const [feedRefreshSeed, setFeedRefreshSeed] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);

  const lastLoggedVideoRef = useRef<string | null>(null);
  const lastWheelAtRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const seenVideoIdsRef = useRef<Set<string>>(new Set());
  const lastTapAtRef = useRef<number>(0);
  const [liveExtraByCategory, setLiveExtraByCategory] = useState<
    Partial<Record<VideoCategory, number>>
  >({});

  const screenTimeStatus = useMemo(
    () =>
      computeScreenTimeStatus(
        activeProfile,
        dailyWatchLogs,
        Date.now(),
        liveExtraByCategory,
      ),
    [activeProfile, dailyWatchLogs, liveExtraByCategory],
  );

  const flushPendingWatchLog = (video: VideoItem | null, completed = false) => {
    if (!video) return;
    const pendingSec = liveExtraByCategory[video.category] || 0;
    if (pendingSec >= 1) {
      onLogWatch(video, pendingSec, completed);
      setLiveExtraByCategory((prev) => ({
        ...prev,
        [video.category]: Math.max(0, (prev[video.category] || 0) - pendingSec),
      }));
    }
  };

  const filteredRanked = useMemo(() => {
    const exhaustedSet = new Set<VideoCategory>(screenTimeStatus.exhaustedCategories);
    const eligible = rankedVideos.filter((item) => {
      if (activeProfile.role === 'child' && exhaustedSet.has(item.video.category)) {
        return false;
      }
      if (!matchesContentNature(item.video, interestFilter)) return false;
      if (selectedCategory !== 'all' && item.video.category !== selectedCategory) {
        return false;
      }
      return true;
    });
    return createRefreshedFeedOrder(eligible, seenVideoIdsRef.current, feedRefreshSeed);
  }, [
    rankedVideos,
    selectedCategory,
    interestFilter,
    activeProfile.role,
    screenTimeStatus.exhaustedCategories,
    feedRefreshSeed,
  ]);

  const safeIndex =
    filteredRanked.length > 0 ? Math.min(currentIndex, filteredRanked.length - 1) : 0;
  const activeEntry = filteredRanked[safeIndex] || null;
  const currentVideo = activeEntry?.video || null;
  const localizedCurrent = useMemo(
    () => (currentVideo ? getLocalizedVideoCopy(currentVideo, displayLanguage) : null),
    [currentVideo, displayLanguage],
  );

  // Warm only the next two thumbnails and one local-video metadata header.
  // The browser's HTTP cache / Android WebView cache owns the actual disk storage.
  useEffect(() => {
    const upcoming = filteredRanked.slice(safeIndex + 1, safeIndex + 3);
    const imagePreloads: HTMLImageElement[] = [];
    for (const entry of upcoming) {
      const url = entry.video.thumbnailUrl;
      if (!url) continue;
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      imagePreloads.push(image);
    }

    const nextLocalVideo = upcoming.find((entry) => entry.video.localVideoUrl)?.video;
    const videoPreload = nextLocalVideo?.localVideoUrl
      ? document.createElement('video')
      : null;
    if (videoPreload && nextLocalVideo?.localVideoUrl) {
      videoPreload.preload = 'metadata';
      videoPreload.src = nextLocalVideo.localVideoUrl;
      videoPreload.load();
    }

    return () => {
      if (videoPreload) {
        videoPreload.pause();
        videoPreload.removeAttribute('src');
        videoPreload.load();
      }
      imagePreloads.length = 0;
    };
  }, [currentVideo?.id, filteredRanked, safeIndex]);

  const effectiveFilter = useMemo(() => {
    const targetId = previewFilterId || currentVideo?.filterId || 'normal';
    return VIDEO_FILTERS.find((f) => f.id === targetId) || VIDEO_FILTERS[0];
  }, [previewFilterId, currentVideo?.filterId]);

  const activeTrack = useMemo(() => {
    const trackId = currentVideo?.musicTrackId || 'none';
    return MUSIC_TRACKS.find((t) => t.id === trackId) || MUSIC_TRACKS[0];
  }, [currentVideo?.musicTrackId]);

  useEffect(() => {
    setPreviewFilterId(null);
    setShowEmbedFrame(false);
    setShowFiltersTray(false);
    setShowMoreMenu(false);
    setElapsedSec(0);
    setCommentError(null);
    setReportConfirmId(null);
  }, [currentVideo?.id]);

  useEffect(() => {
    setLiveExtraByCategory({});
  }, [activeProfile.id, activeProfile.limitResetAtMs]);

  useEffect(() => {
    if (screenTimeStatus.isAppLocked) {
      musicEngine.stop();
      setIsPlaying(false);
    }
  }, [screenTimeStatus.isAppLocked]);

  useEffect(() => {
    if (
      screenTimeStatus.isAppLocked ||
      childTab !== 'home' ||
      !currentVideo ||
      !isPlaying ||
      musicMuted ||
      activeTrack.id === 'none'
    ) {
      musicEngine.stop();
      return;
    }
    musicEngine.start(activeTrack.id, 0.14);
    return () => musicEngine.stop();
  }, [
    screenTimeStatus.isAppLocked,
    childTab,
    currentVideo?.id,
    isPlaying,
    musicMuted,
    activeTrack.id,
  ]);

  useEffect(() => {
    if (screenTimeStatus.isAppLocked || childTab !== 'home' || !currentVideo || !isPlaying) {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setLiveExtraByCategory((prev) => ({
        ...prev,
        [currentVideo.category]: (prev[currentVideo.category] || 0) + 1,
      }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screenTimeStatus.isAppLocked, childTab, currentVideo, isPlaying]);

  useEffect(() => {
    if (!currentVideo) return;
    if (screenTimeStatus.isAppLocked) {
      flushPendingWatchLog(currentVideo, false);
      return;
    }
    const themeState = screenTimeStatus.themes.find(
      (t) => t.category === currentVideo.category,
    );
    if (themeState?.exhausted) {
      flushPendingWatchLog(currentVideo, false);
      return;
    }
    if (elapsedSec === 0) return;
    if (elapsedSec >= currentVideo.durationSec) {
      if (lastLoggedVideoRef.current !== currentVideo.id) {
        lastLoggedVideoRef.current = currentVideo.id;
        flushPendingWatchLog(currentVideo, true);
      }
      onSyncDevicePosition(currentVideo, 0);
      setElapsedSec(0);
      return;
    }
    if (elapsedSec % 15 === 0) {
      flushPendingWatchLog(currentVideo, false);
    }
    if (elapsedSec % 8 === 0) {
      onSyncDevicePosition(currentVideo, elapsedSec);
    }
  }, [
    elapsedSec,
    currentVideo,
    screenTimeStatus.isAppLocked,
    screenTimeStatus.themes,
    onLogWatch,
    onSyncDevicePosition,
  ]);

  const handleNavigate = (delta: number) => {
    if (filteredRanked.length === 0) return;
    if (currentVideo && elapsedSec >= 2 && lastLoggedVideoRef.current !== currentVideo.id) {
      flushPendingWatchLog(currentVideo, false);
    }
    if (currentVideo) seenVideoIdsRef.current.add(currentVideo.id);
    lastLoggedVideoRef.current = null;
    setCurrentIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return filteredRanked.length - 1;
      if (next >= filteredRanked.length) return 0;
      return next;
    });
  };

  useEffect(() => {
    if (childTab !== 'home') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleNavigate(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleNavigate(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const videoComments = useMemo(() => {
    if (!currentVideo) return [];
    return comments.filter(
      (c) => c.videoId === currentVideo.id && c.moderationStatus === 'approved',
    );
  }, [comments, currentVideo]);

  const resumeDevice = useMemo(() => {
    return devices.find(
      (d) =>
        !d.deviceName.includes('(Actuel)') &&
        rankedVideos.some((r) => r.video.id === d.lastVideoId),
    );
  }, [devices, rankedVideos]);

  const uniqueCreators = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of rankedVideos) {
      if (!seen.has(item.video.creatorName)) {
        seen.add(item.video.creatorName);
        list.push(item.video.creatorName);
      }
    }
    return list;
  }, [rankedVideos]);

  const discoverVideos = useMemo(() => {
    const q = discoverQuery.trim().toLowerCase();
    return rankedVideos.filter((item) => {
      if (!matchesContentNature(item.video, interestFilter)) return false;
      if (selectedCategory !== 'all' && item.video.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const copy = getLocalizedVideoCopy(item.video, displayLanguage);
      return (
        copy.title.toLowerCase().includes(q) ||
        copy.description.toLowerCase().includes(q) ||
        item.video.creatorName.toLowerCase().includes(q) ||
        item.video.category.toLowerCase().includes(q)
      );
    });
  }, [rankedVideos, discoverQuery, interestFilter, selectedCategory, displayLanguage]);

  const handleJumpToVideo = (videoId: string, startSec = 0) => {
    setSelectedCategory('all');
    onChangeInterestFilter('all');
    const idx = rankedVideos.findIndex((r) => r.video.id === videoId);
    if (idx >= 0) {
      setCurrentIndex(idx);
      setElapsedSec(startSec);
      setIsPlaying(true);
      setChildTab('home');
    }
  };

  const handleVideoSurfaceTap = () => {
    if (!currentVideo || showEmbedFrame) return;
    const now = Date.now();
    if (now - lastTapAtRef.current < 260) {
      if (!likedVideoIds.includes(currentVideo.id)) {
        onToggleLike(currentVideo);
      }
      setLikeBurst(true);
      window.setTimeout(() => setLikeBurst(false), 650);
    } else {
      setIsPlaying((p) => !p);
    }
    lastTapAtRef.current = now;
  };

  const handleWheelFeed = (e: React.WheelEvent) => {
    if (showCommentsDrawer || Math.abs(e.deltaY) < 28) return;
    const now = Date.now();
    if (now - lastWheelAtRef.current < 480) return;
    lastWheelAtRef.current = now;
    handleNavigate(e.deltaY > 0 ? 1 : -1);
  };

  const handleRefreshFeed = async () => {
    if (isRefreshing || screenTimeStatus.isAppLocked) return;
    setIsRefreshing(true);
    try {
      // Firestore listener already keeps the feed live; this explicit server read
      // also catches the newest published videos immediately after a pull gesture.
      await onRefreshVideos();
    } finally {
      if (currentVideo) seenVideoIdsRef.current.add(currentVideo.id);
      if (seenVideoIdsRef.current.size >= filteredRanked.length) {
        seenVideoIdsRef.current.clear();
      }
      setFeedRefreshSeed((seed) => seed + 1);
      setCurrentIndex(0);
      setElapsedSec(0);
      setIsPlaying(true);
      setPullDistance(0);
      setIsRefreshing(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    setPullDistance(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || showCommentsDrawer || currentIndex !== 0) return;
    const y = e.touches[0]?.clientY ?? touchStartYRef.current;
    const pull = Math.max(0, y - touchStartYRef.current);
    if (pull > 0) setPullDistance(Math.min(112, pull * 0.58));
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || showCommentsDrawer) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const delta = endY - touchStartYRef.current;
    touchStartYRef.current = null;

    if (currentIndex === 0 && delta > 55) {
      if (pullDistance >= 58 || delta >= 100) void handleRefreshFeed();
      else setPullDistance(0);
      return;
    }

    setPullDistance(0);
    if (Math.abs(delta) > 55) handleNavigate(delta < 0 ? 1 : -1);
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVideo) return;
    const mod = moderateText(commentInput);
    if (!mod.allowed) {
      setCommentError(mod.reason || 'Commentaire bloqué par la modération.');
      onAddComment(currentVideo, commentInput, mod.reason);
      return;
    }
    setCommentError(null);
    onAddComment(currentVideo, commentInput.trim());
    setCommentInput('');
  };

  const handleQuickReaction = (phrase: string) => {
    if (!currentVideo) return;
    setCommentError(null);
    onAddComment(currentVideo, phrase);
  };

  const remainingMinutes = screenTimeStatus.remainingTotalMinutes;

  const isLiked = currentVideo ? likedVideoIds.includes(currentVideo.id) : false;
  const isSaved = currentVideo ? savedVideoIds.includes(currentVideo.id) : false;
  const isFollowed = currentVideo
    ? followedCreators.includes(currentVideo.creatorName)
    : false;
  const progressPct =
    currentVideo && currentVideo.durationSec > 0
      ? Math.min(100, Math.round((elapsedSec / currentVideo.durationSec) * 100))
      : 0;

  const myCreatedVideos = useMemo(
    () => allVideos.filter((v) => v.creatorName === activeProfile.name),
    [allVideos, activeProfile.name],
  );
  const mySavedVideos = useMemo(
    () => allVideos.filter((v) => savedVideoIds.includes(v.id)),
    [allVideos, savedVideoIds],
  );
  const myLikedVideos = useMemo(
    () => allVideos.filter((v) => likedVideoIds.includes(v.id)),
    [allVideos, likedVideoIds],
  );
  const profileGridVideos =
    profileSubTab === 'created'
      ? myCreatedVideos
      : profileSubTab === 'saved'
      ? mySavedVideos
      : myLikedVideos;

  return (
    <div className="min-h-screen bg-black text-white flex flex-col lg:flex-row">
      {/* Desktop TikTok Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between bg-black border-r border-white/10 p-4 sticky top-0 h-screen">
        <div className="space-y-5 overflow-y-auto pr-1">
          <div className="flex items-center justify-between px-2 pt-1">
            <button
              type="button"
              onClick={() => setChildTab('home')}
              className="flex items-center gap-2.5 text-2xl font-display font-bold tracking-tight text-white cursor-pointer"
            >
              <img
                src={kidtokAppIcon}
                alt="KidTok"
                className="w-8 h-8 rounded-lg object-cover shrink-0"
              />
              <span>KidTok</span>
            </button>
          </div>

          <nav className="space-y-1" aria-label="Navigation enfant TikTok">
            {(
              [
                { id: 'home', label: 'Pour toi', icon: Home },
                { id: 'discover', label: 'Découvrir', icon: Compass },
                { id: 'create', label: 'Créer', icon: Plus },
                { id: 'inbox', label: 'Activité', icon: MessageSquareHeart },
                { id: 'profile', label: 'Profil', icon: UserIcon },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = childTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChildTab(item.id)}
                  className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-[15px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'text-[#FE2C55] bg-white/5'
                      : 'text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Followed Creators */}
          <div className="pt-4 border-t border-white/10 space-y-2.5">
            <p className="px-3 text-xs font-semibold text-zinc-400">
              Comptes créateurs
            </p>
            <div className="space-y-1">
              {uniqueCreators.slice(0, 5).map((creator) => {
                const followed = followedCreators.includes(creator);
                const firstVid = rankedVideos.find((r) => r.video.creatorName === creator);
                return (
                  <button
                    key={creator}
                    type="button"
                    onClick={() => {
                      if (firstVid) handleJumpToVideo(firstVid.video.id, 0);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-white/5 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-zinc-800 border border-white/15 flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {getInitials(creator)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {creator}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {toHandle(creator)}
                        </p>
                      </div>
                    </div>
                    {followed && (
                      <span className="text-[11px] text-[#25F4EE] font-medium shrink-0">
                        Suivi
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {resumeDevice && (
            <div className="p-3 rounded-xl bg-zinc-900/90 border border-white/10 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <MonitorSmartphone className="w-4 h-4 text-[#25F4EE] shrink-0" />
                <span className="truncate">Reprise : {resumeDevice.deviceName}</span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {resumeDevice.lastVideoTitle} · 0:{String(resumeDevice.lastPositionSec).padStart(2, '0')}
              </p>
              <button
                type="button"
                onClick={() => handleJumpToVideo(resumeDevice.lastVideoId, resumeDevice.lastPositionSec)}
                className="w-full py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
              >
                Reprendre ici
              </button>
            </div>
          )}
        </div>

        {/* Bottom Parent/QR Switcher on Desktop Sidebar */}
        <div className="pt-4 border-t border-white/10 space-y-2">
          {activeProfile.role === 'child' && (
            <div className="p-3 rounded-xl bg-zinc-900/80 border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400">
                  {activeProfile.schoolLevel ? `Cours ${activeProfile.schoolLevel}` : 'Temps total'}
                  {activeProfile.childAge ? ` · ${activeProfile.childAge} ans` : ''}
                </span>
                <span className="font-mono font-semibold text-[#25F4EE] tabular-nums">
                  {screenTimeStatus.remainingTotalMinutes} min
                </span>
              </div>
              <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#25F4EE] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (screenTimeStatus.totalWatchedSeconds /
                          Math.max(1, screenTimeStatus.totalLimitMinutes * 60)) *
                          100,
                      ),
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {pairingBannerMsg && (
            <p className="text-[11px] text-emerald-400 px-1 leading-snug">
              {pairingBannerMsg}
            </p>
          )}
          <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-zinc-900 border border-white/10" role="group" aria-label="Langue des vidéos">
            <Languages className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-1">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onChangeDisplayLanguage(lang.code)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                    displayLanguage === lang.code
                      ? 'bg-[#FE2C55] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {lang.shortLabel}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-900 rounded-lg" role="group" aria-label="Choix de l'interface Enfant ou Parent">
            <button
              type="button"
              onClick={() => setChildTab('home')}
              className="py-1.5 px-2 rounded-md text-xs font-semibold bg-white text-black whitespace-nowrap"
            >
              App Enfant
            </button>
            <button
              type="button"
              onClick={onOpenParentMode}
              className="py-1.5 px-2 rounded-md text-xs font-semibold text-zinc-300 hover:text-white whitespace-nowrap"
            >
              App Parent
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenPairingModal}
            className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5 text-[#25F4EE]" />
            <span>Lier via QR Code</span>
          </button>
        </div>
      </aside>

      {/* Main Child Content Area */}
      <main className="flex-1 min-w-0 pb-14 lg:pb-0">
        {screenTimeStatus.isAppLocked ? (
          <div className="min-h-[calc(100dvh-56px)] lg:min-h-screen flex items-center justify-center p-6 bg-zinc-950">
            <div className="max-w-md w-full bg-zinc-900 border border-white/15 rounded-3xl p-6 sm:p-7 text-center space-y-5 shadow-2xl">
              <div className="mx-auto relative w-16 h-16">
                <img
                  src={kidtokAppIcon}
                  alt="KidTok"
                  className="w-16 h-16 rounded-2xl object-cover border border-white/15 shadow-lg"
                />
                <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#FE2C55] border-2 border-zinc-900 flex items-center justify-center text-white">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-xl font-display font-bold text-white">
                  KidTok est verrouillé
                </h1>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {screenTimeStatus.lockReason === 'manual'
                    ? `L’espace de ${activeProfile.name} a été verrouillé par les parents.`
                    : screenTimeStatus.lockReason === 'bedtime'
                    ? `Pause du soir active depuis ${activeProfile.bedtimeHour} — l’application est verrouillée jusqu’au matin.`
                    : `La durée totale autorisée aujourd’hui (${screenTimeStatus.totalLimitMinutes} min) est atteinte pour ${activeProfile.name}.`}
                </p>
                {(activeProfile.schoolLevel || activeProfile.childAge) && (
                  <p className="text-[11px] text-[#25F4EE] font-medium">
                    Profil scolaire : {activeProfile.schoolLevel || 'CM1'}
                    {activeProfile.childAge ? ` · ${activeProfile.childAge} ans` : ''}
                  </p>
                )}
              </div>

              <div className="bg-zinc-950 border border-white/10 rounded-2xl p-4 space-y-2 text-left">
                <p className="text-xs font-semibold text-zinc-300">
                  Temps utilisé par thème aujourd’hui
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {screenTimeStatus.themes
                    .filter((t) => t.allowed)
                    .map((t) => (
                      <div
                        key={t.category}
                        className="flex items-center justify-between text-[11px] bg-zinc-900 px-2.5 py-1.5 rounded-lg"
                      >
                        <span className="text-zinc-300 truncate">{t.category}</span>
                        <span className="font-mono tabular-nums text-white shrink-0 ml-1">
                          {t.watchedMinutes}/{t.limitMinutes}m
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenParentMode}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#FE2C55] hover:bg-[#e5234a] text-white text-xs font-semibold transition-colors"
                >
                  Ouvrir l’App Parent (Déverrouiller)
                </button>
                <button
                  type="button"
                  onClick={onOpenProfileModal}
                  className="py-2.5 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold transition-colors"
                >
                  Changer de profil
                </button>
              </div>
            </div>
          </div>
        ) : (
        <>
        {childTab !== 'home' && (
          <header className="lg:hidden sticky top-0 z-30 h-12 px-4 bg-black/95 backdrop-blur-md border-b border-white/10 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setChildTab('home')}
              className="flex items-center gap-2 text-base font-display font-bold tracking-tight text-white"
            >
              <img
                src={kidtokAppIcon}
                alt="KidTok"
                className="w-7 h-7 rounded-lg object-cover shrink-0"
              />
              <span>KidTok</span>
            </button>
            <button
              type="button"
              onClick={onOpenParentMode}
              className="px-2.5 py-1.5 rounded-full bg-zinc-900 border border-white/15 text-xs font-medium text-white flex items-center gap-1 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Parent</span>
            </button>
          </header>
        )}
        {childTab === 'home' && (
          <div className="h-[calc(100dvh-56px)] lg:h-screen flex items-center justify-center relative overflow-hidden bg-black lg:px-6 lg:py-4 gap-5">
            {currentVideo ? (
              <>
                {/* Vertical 9:16 TikTok Video Stage */}
                <div
                  onWheel={handleWheelFeed}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  className="relative w-full h-full lg:h-[min(860px,calc(100vh-32px))] lg:w-auto lg:aspect-[9/16] max-w-[440px] bg-zinc-950 lg:rounded-2xl overflow-hidden lg:border lg:border-white/15 select-none"
                >
                  {((pullDistance > 0 && currentIndex === 0) || isRefreshing) && (
                    <div
                      className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full bg-black/75 border border-white/15 px-3 py-2 text-xs text-white shadow-lg"
                      style={{ transform: `translate(-50%, ${Math.max(0, pullDistance - 28)}px)` }}
                      role="status"
                      aria-live="polite"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                      <span>{isRefreshing ? 'Recherche de nouvelles vidéos…' : pullDistance >= 58 ? 'Relâcher pour actualiser' : 'Tirer pour actualiser'}</span>
                    </div>
                  )}

                  {/* Video Visual Layer */}
                  <div
                    onClick={handleVideoSurfaceTap}
                    className="w-full h-full cursor-pointer relative"
                  >
                    {showEmbedFrame && currentVideo.embedUrl ? (
                      <iframe
                        src={currentVideo.embedUrl}
                        title={currentVideo.title}
                        className="w-full h-full border-0"
                        allow="autoplay; encrypted-media; picture-in-picture"
                        sandbox="allow-scripts allow-same-origin allow-presentation"
                      />
                    ) : currentVideo.localVideoUrl ? (
                      <video
                        src={currentVideo.localVideoUrl}
                        autoPlay={isPlaying}
                        preload="auto"
                        loop
                        muted={musicMuted}
                        playsInline
                        style={{ filter: effectiveFilter.cssFilter }}
                        className="w-full h-full object-cover"
                      />
                    ) : currentVideo.thumbnailUrl ? (
                      <img
                        src={currentVideo.thumbnailUrl}
                        alt={currentVideo.title}
                        loading="eager"
                        decoding="async"
                        fetchPriority="high"
                        referrerPolicy="no-referrer"
                        style={{
                          filter: effectiveFilter.cssFilter,
                          transform: isPlaying ? 'scale(1.05)' : 'scale(1)',
                          transition: 'transform 6s ease-out, filter 200ms ease',
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        style={{ filter: effectiveFilter.cssFilter }}
                        className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-black flex items-center justify-center p-8 text-center"
                      >
                        <p className="text-white text-xl font-display font-semibold">
                          {currentVideo.title}
                        </p>
                      </div>
                    )}

                    {/* Top & Bottom TikTok Readability Scrims */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 via-black/30 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

                    {/* Center Play Feedback on Pause */}
                    {!isPlaying && !showEmbedFrame && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white">
                          <Play className="w-8 h-8 translate-x-0.5 fill-white" />
                        </div>
                      </div>
                    )}

                    {/* Double-Tap Heart Burst */}
                    {likeBurst && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <Heart className="w-20 h-20 text-[#FE2C55] fill-[#FE2C55] animate-ping" />
                      </div>
                    )}
                  </div>

                  {/* Floating TikTok Top Tabs Overlay */}
                  <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2">
                    <div className="lg:hidden flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setChildTab('home')}
                        aria-label="Accueil KidTok"
                        className="w-9 h-9 rounded-xl overflow-hidden border border-white/20 bg-black/60 shrink-0 shadow-sm"
                      >
                        <img
                          src={kidtokAppIcon}
                          alt="KidTok"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={onOpenParentMode}
                        aria-label="Passer à l'App Parent"
                        className="min-h-[36px] px-2.5 rounded-full bg-black/50 backdrop-blur-sm text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Parent</span>
                      </button>
                    </div>

                    <div
                      className="mx-auto flex items-center gap-5 text-[15px] font-semibold"
                      role="group"
                      aria-label="Filtrer par intérêt"
                    >
                      {(
                        [
                          { id: 'educatif', label: 'Éducatif' },
                          { id: 'all', label: 'Pour toi' },
                          { id: 'divertissant', label: 'Loisirs' },
                        ] as const
                      ).map((tab) => {
                        const active = interestFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              onChangeInterestFilter(tab.id);
                              setCurrentIndex(0);
                            }}
                            className={`relative py-1 transition-opacity whitespace-nowrap ${
                              active ? 'text-white' : 'text-white/65 hover:text-white'
                            }`}
                          >
                            <span>{tab.label}</span>
                            {active && (
                              <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-7 h-[2.5px] bg-white rounded-full" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const order: SupportedLanguage[] = ['fr', 'en', 'es', 'ar'];
                          const next = order[(order.indexOf(displayLanguage) + 1) % order.length];
                          onChangeDisplayLanguage(next);
                        }}
                        aria-label="Changer la langue d'affichage"
                        className="min-h-[36px] px-2 rounded-full bg-black/50 backdrop-blur-sm text-[11px] font-semibold text-white whitespace-nowrap"
                      >
                        {displayLanguage.toUpperCase()}
                      </button>
                      {currentVideo.embedUrl && (
                        <button
                          type="button"
                          onClick={() => setShowEmbedFrame((s) => !s)}
                          className="min-h-[36px] px-2.5 rounded-full bg-black/50 backdrop-blur-sm text-[11px] font-medium text-white whitespace-nowrap"
                        >
                          {showEmbedFrame ? 'Aperçu' : 'Source'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setChildTab('discover')}
                        aria-label="Rechercher ou explorer"
                        className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/45 backdrop-blur-sm text-white"
                      >
                        <Search className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Optional Screen Overlay Text */}
                  {currentVideo.overlayText && !showEmbedFrame && (
                    <div className="pointer-events-none absolute top-16 inset-x-10 flex justify-center z-10">
                      <p className="px-3 py-1 rounded-lg bg-black/60 text-white text-xs font-medium text-center backdrop-blur-sm">
                        {currentVideo.overlayText}
                      </p>
                    </div>
                  )}

                  {/* Right Vertical TikTok Action Rail */}
                  <div className="absolute right-2.5 bottom-5 z-20 flex flex-col items-center gap-4">
                    {/* Creator Avatar + Follow Plus */}
                    <div className="relative mb-1">
                      <button
                        type="button"
                        onClick={() => onToggleFollow(currentVideo.creatorName)}
                        aria-label={
                          isFollowed
                            ? `Ne plus suivre ${currentVideo.creatorName}`
                            : `Suivre ${currentVideo.creatorName}`
                        }
                        className="w-11 h-11 rounded-full bg-zinc-800 border-2 border-white flex items-center justify-center text-xs font-bold text-white shadow-md"
                      >
                        {getInitials(currentVideo.creatorName)}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFollow(currentVideo.creatorName)}
                        aria-label={isFollowed ? 'Suivi' : 'Suivre'}
                        className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full flex items-center justify-center text-white shadow ${
                          isFollowed ? 'bg-zinc-700' : 'bg-[#FE2C55]'
                        }`}
                      >
                        {isFollowed ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Like Heart */}
                    <button
                      type="button"
                      onClick={() => onToggleLike(currentVideo)}
                      aria-label={`Aimer la vidéo (${currentVideo.likesCount})`}
                      className="min-w-[44px] flex flex-col items-center gap-1 text-white"
                    >
                      <Heart
                        className={`w-7 h-7 drop-shadow transition-transform active:scale-125 ${
                          isLiked ? 'text-[#FE2C55] fill-[#FE2C55]' : 'text-white fill-white/10'
                        }`}
                      />
                      <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                        {currentVideo.likesCount}
                      </span>
                    </button>

                    {/* Comments Drawer Trigger */}
                    <button
                      type="button"
                      onClick={() => setShowCommentsDrawer((v) => !v)}
                      aria-label={`Commentaires (${videoComments.length})`}
                      className="min-w-[44px] flex flex-col items-center gap-1 text-white"
                    >
                      <MessageCircle className="w-7 h-7 fill-white text-white drop-shadow" />
                      <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                        {videoComments.length}
                      </span>
                    </button>

                    {/* Bookmark / Favoris */}
                    <button
                      type="button"
                      onClick={() => onToggleSave(currentVideo.id)}
                      aria-label={isSaved ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                      className="min-w-[44px] flex flex-col items-center gap-1 text-white"
                    >
                      <Bookmark
                        className={`w-7 h-7 drop-shadow ${
                          isSaved ? 'text-[#FACE15] fill-[#FACE15]' : 'text-white fill-white/10'
                        }`}
                      />
                      <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                        {isSaved ? 'Enregistré' : 'Favoris'}
                      </span>
                    </button>

                    {/* Visual Filters Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowFiltersTray((v) => !v)}
                      aria-label="Filtres visuels"
                      className="min-w-[44px] flex flex-col items-center gap-1 text-white"
                    >
                      <SlidersHorizontal
                        className={`w-6 h-6 drop-shadow ${
                          showFiltersTray ? 'text-[#25F4EE]' : 'text-white'
                        }`}
                      />
                      <span className="text-[11px] font-semibold drop-shadow">Filtres</span>
                    </button>

                    {/* Report / Options */}
                    <button
                      type="button"
                      onClick={() => setShowMoreMenu((v) => !v)}
                      aria-label="Signaler ou source"
                      className="min-w-[44px] flex flex-col items-center gap-1 text-white"
                    >
                      <Flag className="w-6 h-6 drop-shadow" />
                      <span className="text-[11px] font-semibold drop-shadow">Signaler</span>
                    </button>

                    {/* Rotating Vinyl Music Disc */}
                    <button
                      type="button"
                      onClick={() => setMusicMuted((m) => !m)}
                      aria-label={musicMuted ? 'Activer la musique' : 'Couper la musique'}
                      className="relative w-10 h-10 rounded-full bg-zinc-900 border-[6px] border-zinc-800 flex items-center justify-center shadow-lg"
                    >
                      <div
                        className={`w-6 h-6 rounded-full bg-gradient-to-tr from-[#FE2C55] to-[#25F4EE] flex items-center justify-center ${
                          isPlaying && !musicMuted ? 'animate-vinyl-spin' : ''
                        }`}
                      >
                        {musicMuted ? (
                          <VolumeX className="w-3 h-3 text-white" />
                        ) : (
                          <Music className="w-3 h-3 text-white" />
                        )}
                      </div>
                    </button>
                  </div>

                  {/* Optional Popover for Report & Source */}
                  {showMoreMenu && (
                    <div className="absolute right-16 bottom-20 z-30 w-56 bg-zinc-900/95 backdrop-blur-md border border-white/15 rounded-xl p-2 space-y-1 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          onReportVideo(currentVideo);
                          setReportConfirmId(currentVideo.id);
                          setShowMoreMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs text-rose-300 hover:bg-white/10 flex items-center gap-2"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Signaler au contrôle parental</span>
                      </button>
                      {currentVideo.sourceUrl && (
                        <a
                          href={currentVideo.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full text-left px-3 py-2 rounded-lg text-xs text-zinc-200 hover:bg-white/10 flex items-center gap-2"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Ouvrir source ({getPlatformDisplayName(currentVideo.platform)})</span>
                        </a>
                      )}
                    </div>
                  )}

                  {/* Optional Live TikTok Visual Filter Strip */}
                  {showFiltersTray && (
                    <div className="absolute bottom-28 left-3 right-16 z-30 bg-black/75 backdrop-blur-md border border-white/15 rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-zinc-300">
                        <span>Filtre en direct : {effectiveFilter.label}</span>
                        <button
                          type="button"
                          onClick={() => setShowFiltersTray(false)}
                          aria-label="Fermer les filtres"
                          className="text-zinc-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {VIDEO_FILTERS.map((flt) => {
                          const active = effectiveFilter.id === flt.id;
                          return (
                            <button
                              key={flt.id}
                              type="button"
                              onClick={() => setPreviewFilterId(flt.id)}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                                active
                                  ? 'bg-[#FE2C55] text-white'
                                  : 'bg-white/10 text-zinc-200 hover:bg-white/20'
                              }`}
                            >
                              {flt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Bottom-Left TikTok Creator, Caption & Audio Metadata */}
                  {!showEmbedFrame && localizedCurrent && (
                    <div
                      dir={displayLanguage === 'ar' ? 'rtl' : 'ltr'}
                      className="pointer-events-none absolute bottom-4 left-3.5 right-16 z-20 space-y-1.5 text-white"
                    >
                      {reportConfirmId === currentVideo.id && (
                        <p className="pointer-events-auto text-[11px] bg-amber-950/90 border border-amber-500/40 text-amber-200 px-2.5 py-1 rounded-lg">
                          Signalement envoyé au parent.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                        <span>{toHandle(currentVideo.creatorName)}</span>
                        <span aria-hidden="true" className="text-white/60">·</span>
                        <span className="text-xs font-normal text-white/80">
                          {CONTENT_NATURE_LABEL[currentVideo.contentNature]}
                        </span>
                        {activeEntry?.schoolBadge && (
                          <span className="px-1.5 py-0.5 rounded bg-[#25F4EE]/20 text-[#25F4EE] text-[10px] font-semibold">
                            {activeEntry.schoolBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] font-semibold leading-snug text-white line-clamp-2">
                        {localizedCurrent.title}{' '}
                        <span className="font-normal text-[#25F4EE]">
                          #{currentVideo.category.replace(/\s+/g, '')}
                        </span>
                      </p>
                      {localizedCurrent.description && (
                        <p className="text-[11px] leading-snug text-white/80 line-clamp-2">
                          {localizedCurrent.description}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setMusicMuted((m) => !m)}
                        className="pointer-events-auto flex items-center gap-1.5 text-xs text-white/90 max-w-full"
                      >
                        {musicMuted ? (
                          <VolumeX className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {activeTrack.id !== 'none'
                            ? `${activeTrack.title} · ${activeTrack.bpm} BPM`
                            : `Son original · ${currentVideo.creatorName}`}
                        </span>
                      </button>
                      {!isPlaying && (
                        <p className="text-[11px] font-mono tabular-nums text-white/75">
                          0:{String(elapsedSec).padStart(2, '0')} / 0:{String(currentVideo.durationSec).padStart(2, '0')}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Ultra-Thin Bottom Edge TikTok Progress Bar */}
                  <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/20 z-20">
                    <div
                      className="h-full bg-white transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Desktop Vertical Up / Down Stepper Rail (TikTok Web Signature) */}
                <div className="hidden lg:flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavigate(-1)}
                    aria-label="Vidéo précédente"
                    className="w-11 h-11 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex items-center justify-center text-white transition-colors"
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                    {safeIndex + 1}/{filteredRanked.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleNavigate(1)}
                    aria-label="Vidéo suivante"
                    className="w-11 h-11 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex items-center justify-center text-white transition-colors"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Mettre en pause' : 'Lire la vidéo'}
                    className="w-11 h-11 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex items-center justify-center text-white transition-colors mt-2"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                </div>

                {/* TikTok Comments Drawer (Mobile Bottom Sheet / Desktop Side Panel) */}
                {showCommentsDrawer && (
                  <aside
                    aria-label="Commentaires modérés"
                    className="fixed inset-x-0 bottom-0 z-40 lg:static lg:w-80 lg:h-[min(860px,calc(100vh-32px))] bg-zinc-950 border-t lg:border border-white/15 rounded-t-3xl lg:rounded-2xl flex flex-col max-h-[72dvh] lg:max-h-none shadow-2xl"
                  >
                    <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto mt-2.5 lg:hidden" />
                    <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-white tabular-nums">
                        {videoComments.length} commentaires
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowCommentsDrawer(false)}
                        aria-label="Fermer les commentaires"
                        className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="px-4 py-2.5 border-b border-white/10 text-[11px] text-zinc-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Modération mineurs active : propos blessants et liens bloqués.</span>
                    </div>

                    <div className="px-4 py-2.5 flex flex-wrap gap-1.5 border-b border-white/10">
                      {QUICK_REACTIONS.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() => handleQuickReaction(phrase)}
                          className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[11px] text-zinc-200 whitespace-nowrap"
                        >
                          {phrase}
                        </button>
                      ))}
                    </div>

                    <div className="kidtok-scroll-area flex-1 overflow-y-auto px-4 divide-y divide-white/10">
                      {videoComments.length === 0 ? (
                        <p className="py-8 text-center text-xs text-zinc-500">
                          Sois le premier à laisser un mot sympa !
                        </p>
                      ) : (
                        videoComments.map((cmt) => (
                          <div key={cmt.id} className="py-3 flex gap-2.5">
                            <span className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                              {getInitials(cmt.authorName)}
                            </span>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-zinc-300">
                                  {cmt.authorName}
                                </span>
                                <span className="text-zinc-500 tabular-nums">
                                  {new Date(cmt.createdAtMs).toLocaleTimeString('fr-FR', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <p className="text-xs text-white leading-relaxed">{cmt.text}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      onSubmit={handleSubmitComment}
                      className="p-3 border-t border-white/10 space-y-2"
                    >
                      {commentError && (
                        <p role="alert" className="text-[11px] text-rose-300 bg-rose-950/60 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                          {commentError}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          placeholder="Ajouter un commentaire bienveillant..."
                          maxLength={240}
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-full text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#FE2C55]"
                        />
                        <button
                          type="submit"
                          aria-label="Envoyer le commentaire"
                          className="w-9 h-9 rounded-full bg-[#FE2C55] hover:bg-[#e5234a] text-white flex items-center justify-center shrink-0"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </form>
                  </aside>
                )}
              </>
            ) : (
              <div className="max-w-sm mx-4 bg-zinc-950 border border-white/15 rounded-2xl p-6 text-center space-y-3">
                <h2 className="text-base font-semibold text-white">
                  Aucune vidéo pour ce filtre
                </h2>
                <p className="text-xs text-zinc-400">
                  {strictWhitelistMode
                    ? 'Le mode Liste blanche stricte est activé par le parent.'
                    : 'Essaie un autre onglet ou une autre catégorie.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    onChangeInterestFilter('all');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#FE2C55] text-white text-xs font-semibold"
                >
                  Revenir à Pour toi
                </button>
              </div>
            )}
          </div>
        )}

        {childTab === 'discover' && (
          <div className="max-w-4xl mx-auto px-4 py-5 space-y-5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={discoverQuery}
                  onChange={(e) => setDiscoverQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setDiscoverQuery('');
                  }}
                  placeholder="Rechercher un cours, un examen, un test interactif, un PDF ou une vidéo..."
                  className="w-full pl-9 pr-3 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#FE2C55]"
                />
              </div>
            </div>

            <DiscoverLearningHub
              activeProfile={activeProfile}
              discoverVideos={discoverVideos}
              discoverQuery={discoverQuery}
              onChangeDiscoverQuery={setDiscoverQuery}
              interestFilter={interestFilter}
              onChangeInterestFilter={onChangeInterestFilter}
              selectedCategory={selectedCategory}
              onChangeSelectedCategory={setSelectedCategory}
              allCategories={ALL_CATEGORIES}
              displayLanguage={displayLanguage}
              resumeDevice={resumeDevice}
              onJumpToVideo={handleJumpToVideo}
              onRecordStudyActivity={onLogStudyActivity}
            />
          </div>
        )}

        {childTab === 'create' && (
          <div className="py-2">
            <VideoEditorView
              activeProfile={activeProfile}
              onPublishVideo={onPublishVideo}
              darkTheme
            />
          </div>
        )}

        {childTab === 'inbox' && (
          <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-display font-bold text-white">
                Activité & Bien-être numérique
              </h1>
              <p className="text-xs text-zinc-400">
                Espace sécurisé sans messagerie privée avec des inconnus.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-1">
                <p className="text-xs text-zinc-400">Avant verrouillage total</p>
                <p className="text-2xl font-display font-bold tabular-nums text-[#25F4EE]">
                  {remainingMinutes} min
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  {formatDurationCompact(screenTimeStatus.totalWatchedSeconds)} / {screenTimeStatus.totalLimitMinutes} min
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-1">
                <p className="text-xs text-zinc-400">Programme scolaire</p>
                <p className="text-2xl font-display font-bold text-white">
                  {activeProfile.schoolLevel || 'CM1'}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {activeProfile.childAge ? `${activeProfile.childAge} ans · Cours adaptés` : 'Cours ciblés'}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-1 col-span-2 sm:col-span-1">
                <p className="text-xs text-zinc-400">Pause du soir</p>
                <p className="text-2xl font-display font-bold tabular-nums text-white">
                  {activeProfile.bedtimeHour}
                </p>
                <p className="text-[11px] text-zinc-500">
                  Réglée par le contrôle parental
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-3">
              <h2 className="text-sm font-semibold text-white">
                Durées restantes par thème aujourd’hui
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {screenTimeStatus.themes
                  .filter((t) => t.allowed)
                  .map((t) => {
                    const pct = Math.min(
                      100,
                      Math.round((t.watchedSeconds / Math.max(1, t.limitMinutes * 60)) * 100),
                    );
                    return (
                      <div key={t.category} className="p-3 rounded-xl bg-zinc-950 border border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-white">{t.category}</span>
                          <span className={`font-mono tabular-nums ${t.exhausted ? 'text-[#FE2C55]' : 'text-[#25F4EE]'}`}>
                            {t.exhausted ? 'Épuisé' : `${t.remainingMinutes} min restantes`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${t.exhausted ? 'bg-[#FE2C55]' : 'bg-[#25F4EE]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-3">
              <h2 className="text-sm font-semibold text-white">
                Notifications familiales récentes
              </h2>
              <div className="divide-y divide-white/10">
                {activityLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {log.videoTitle}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {log.action === 'like'
                          ? 'Coup de cœur envoyé'
                          : log.action === 'comment'
                          ? 'Commentaire bienveillant publié'
                          : log.action === 'moderation'
                          ? 'Filtre de sécurité déclenché'
                          : 'Vidéo regardée'}{' '}
                        · {log.deviceName}
                      </p>
                    </div>
                    <span className="text-[11px] text-zinc-500 tabular-nums shrink-0">
                      {new Date(log.createdAtMs).toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {childTab === 'profile' && (
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="w-20 h-20 rounded-full bg-zinc-800 border-2 border-white/25 flex items-center justify-center text-2xl font-display font-bold text-white">
                {getInitials(activeProfile.name)}
              </div>
              <div>
                <h1 className="text-lg font-display font-bold text-white">
                  {activeProfile.name}
                </h1>
                <p className="text-xs text-zinc-400">
                  {toHandle(activeProfile.name)} · Âge {activeProfile.ageBracket} ans
                </p>
              </div>

              <div className="flex items-center gap-8 pt-1">
                <div>
                  <p className="text-base font-bold tabular-nums text-white">
                    {followedCreators.length}
                  </p>
                  <p className="text-[11px] text-zinc-400">Suivis</p>
                </div>
                <div>
                  <p className="text-base font-bold tabular-nums text-white">
                    {myLikedVideos.length}
                  </p>
                  <p className="text-[11px] text-zinc-400">J’aime</p>
                </div>
                <div>
                  <p className="text-base font-bold tabular-nums text-white">
                    {mySavedVideos.length}
                  </p>
                  <p className="text-[11px] text-zinc-400">Favoris</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenPairingModal}
                  className="px-4 py-2 rounded-lg bg-zinc-900 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#25F4EE]" />
                  <span>Lier via QR Code</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenProfileModal}
                  className="px-4 py-2 rounded-lg bg-zinc-900 border border-white/15 text-xs font-semibold text-white"
                >
                  Changer de profil
                </button>
                <button
                  type="button"
                  onClick={onOpenParentMode}
                  className="px-4 py-2 rounded-lg bg-[#FE2C55] text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>App Parent</span>
                </button>
              </div>
            </div>

            <div className="border-b border-white/15 grid grid-cols-3">
              {(
                [
                  { id: 'saved', label: `Favoris (${mySavedVideos.length})` },
                  { id: 'liked', label: `J’aime (${myLikedVideos.length})` },
                  { id: 'created', label: `Mes créations (${myCreatedVideos.length})` },
                ] as const
              ).map((tab) => {
                const active = profileSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setProfileSubTab(tab.id)}
                    className={`py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-white text-white'
                        : 'border-transparent text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {profileGridVideos.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500">
                Aucune vidéo dans cet onglet pour le moment.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                {profileGridVideos.map((vid) => {
                  const copy = getLocalizedVideoCopy(vid, displayLanguage);
                  return (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => handleJumpToVideo(vid.id, 0)}
                    className="kidtok-scroll-item kidtok-scroll-item--video relative aspect-[9/16] bg-zinc-900 rounded-lg overflow-hidden text-left"
                  >
                    {vid.thumbnailUrl && (
                      <img
                        src={vid.thumbnailUrl}
                        alt={copy.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent">
                      <p className="text-[10px] font-medium text-white truncate">
                        {copy.title}
                      </p>
                    </div>
                  </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        </>
        )}
      </main>

      {/* Mobile TikTok 5-Tab Bottom Navigation Bar (<= 15% cap, 56px) */}
      <nav
        aria-label="Navigation mobile TikTok Enfant"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-black border-t border-white/15 grid grid-cols-5 items-center"
      >
        <button
          type="button"
          onClick={() => setChildTab('home')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            childTab === 'home' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Accueil</span>
        </button>

        <button
          type="button"
          onClick={() => setChildTab('discover')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            childTab === 'discover' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>Découvrir</span>
        </button>

        {/* Iconic TikTok Cyan/White/Crimson Create Button */}
        <button
          type="button"
          onClick={() => setChildTab('create')}
          aria-label="Créer une vidéo"
          className="flex items-center justify-center"
        >
          <span className="relative z-0 inline-flex items-center justify-center w-11 h-7">
            <span className="absolute left-0 inset-y-0 w-9 rounded-lg bg-[#25F4EE]" />
            <span className="absolute right-0 inset-y-0 w-9 rounded-lg bg-[#FE2C55]" />
            <span className="relative z-10 inline-flex items-center justify-center w-9 h-7 rounded-lg bg-white text-black">
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setChildTab('inbox')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            childTab === 'inbox' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <MessageSquareHeart className="w-5 h-5" />
          <span>Activité</span>
        </button>

        <button
          type="button"
          onClick={() => setChildTab('profile')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            childTab === 'profile' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>Profil</span>
        </button>
      </nav>
    </div>
  );
};
