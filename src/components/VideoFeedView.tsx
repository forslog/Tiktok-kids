import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flag,
  Heart,
  Languages,
  MonitorSmartphone,
  Music,
  Pause,
  Play,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  CONTENT_NATURE_LABEL,
  MUSIC_TRACKS,
  VIDEO_FILTERS,
} from '../data/presets';
import {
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

interface VideoFeedViewProps {
  rankedVideos: RankedVideo[];
  activeProfile: FamilyProfile;
  strictWhitelistMode: boolean;
  comments: CommentItem[];
  devices: ConnectedDevice[];
  likedVideoIds: string[];
  interestFilter: 'all' | Exclude<ContentNature, 'mixte'>;
  displayLanguage: SupportedLanguage;
  onChangeInterestFilter: (filter: 'all' | Exclude<ContentNature, 'mixte'>) => void;
  onChangeDisplayLanguage: (lang: SupportedLanguage) => void;
  onToggleLike: (video: VideoItem) => void;
  onAddComment: (video: VideoItem, text: string, blockedReason?: string) => void;
  onReportVideo: (video: VideoItem) => void;
  onLogWatch: (video: VideoItem, seconds: number, completed: boolean) => void;
  onSyncDevicePosition: (video: VideoItem, positionSec: number) => void;
}

const QUICK_REACTIONS = [
  'Super explication !',
  'Très instructif',
  'J’essaie aujourd’hui',
];

export const VideoFeedView: React.FC<VideoFeedViewProps> = ({
  rankedVideos,
  activeProfile,
  strictWhitelistMode,
  comments,
  devices,
  likedVideoIds,
  interestFilter,
  displayLanguage,
  onChangeInterestFilter,
  onChangeDisplayLanguage,
  onToggleLike,
  onAddComment,
  onReportVideo,
  onLogWatch,
  onSyncDevicePosition,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | VideoCategory>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [musicMuted, setMusicMuted] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [previewFilterId, setPreviewFilterId] = useState<FilterId | null>(null);
  const [showEmbedFrame, setShowEmbedFrame] = useState(false);
  const [actualDurationSec, setActualDurationSec] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const lastSyncedPositionRef = useRef(0);
  const [commentInput, setCommentInput] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [reportConfirmId, setReportConfirmId] = useState<string | null>(null);

  const lastLoggedVideoRef = useRef<string | null>(null);

  const filteredRanked = useMemo(() => {
    return rankedVideos.filter((item) => {
      if (!matchesContentNature(item.video, interestFilter)) return false;
      if (selectedCategory !== 'all' && item.video.category !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [rankedVideos, selectedCategory, interestFilter]);

  const safeIndex =
    filteredRanked.length > 0 ? Math.min(currentIndex, filteredRanked.length - 1) : 0;
  const activeEntry = filteredRanked[safeIndex] || null;
  const currentVideo = activeEntry?.video || null;
  const localizedCurrent = useMemo(
    () => (currentVideo ? getLocalizedVideoCopy(currentVideo, displayLanguage) : null),
    [currentVideo, displayLanguage],
  );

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
    // External links must open in their provider's player, not remain on the thumbnail.
    setShowEmbedFrame(Boolean(currentVideo?.embedUrl));
    setElapsedSec(0);
    setActualDurationSec(null);
    setPlaybackError(null);
    lastSyncedPositionRef.current = 0;
    setCommentError(null);
    setReportConfirmId(null);
  }, [currentVideo?.id, currentVideo?.embedUrl]);

  useEffect(() => {
    const source = currentVideo?.localVideoUrl;
    const video = videoElementRef.current;
    if (!source || !video) return;

    const isHlsSource = /\.m3u8(?:$|\?)/i.test(source);
    if (isHlsSource && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        capLevelToPlayerSize: true,
        maxBufferLength: 20,
        backBufferLength: 30,
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setPlaybackError('Impossible de lire ce flux HLS. Vérifiez sa disponibilité et ses autorisations CORS.');
          setIsPlaying(false);
        }
      });
      hls.loadSource(source);
      hls.attachMedia(video);
      return () => {
        hls.destroy();
        video.pause();
        video.removeAttribute('src');
        video.load();
      };
    }

    if (isHlsSource && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = source;
    } else if (!isHlsSource) {
      video.src = source;
    }
    return () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [currentVideo?.id, currentVideo?.localVideoUrl]);

  useEffect(() => {
    if (!currentVideo || !isPlaying || musicMuted || activeTrack.id === 'none') {
      musicEngine.stop();
      return;
    }
    musicEngine.start(activeTrack.id, 0.14);
    return () => musicEngine.stop();
  }, [currentVideo?.id, isPlaying, musicMuted, activeTrack.id]);

  useEffect(() => {
    // An iframe does not expose reliable playback state or currentTime.
    // Do not fabricate watch progress for externally hosted videos.
    if (!currentVideo || currentVideo.embedUrl || currentVideo.localVideoUrl || !isPlaying) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentVideo, isPlaying]);

  useEffect(() => {
    if (!currentVideo || currentVideo.embedUrl || currentVideo.localVideoUrl || elapsedSec === 0) return;
    if (elapsedSec >= currentVideo.durationSec) {
      if (lastLoggedVideoRef.current !== currentVideo.id) {
        lastLoggedVideoRef.current = currentVideo.id;
        onLogWatch(currentVideo, currentVideo.durationSec, true);
      }
      onSyncDevicePosition(currentVideo, 0);
      setElapsedSec(0);
      return;
    }
    if (elapsedSec % 8 === 0) {
      onSyncDevicePosition(currentVideo, elapsedSec);
    }
  }, [elapsedSec, currentVideo, onLogWatch, onSyncDevicePosition]);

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

  const handleNavigate = (delta: number) => {
    if (filteredRanked.length === 0) return;
    if (currentVideo && elapsedSec >= 3 && lastLoggedVideoRef.current !== currentVideo.id) {
      onLogWatch(currentVideo, elapsedSec, false);
    }
    lastLoggedVideoRef.current = null;
    setCurrentIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return filteredRanked.length - 1;
      if (next >= filteredRanked.length) return 0;
      return next;
    });
  };

  const handleJumpToVideo = (videoId: string, startSec = 0) => {
    setSelectedCategory('all');
    onChangeInterestFilter('all');
    const idx = rankedVideos.findIndex((r) => r.video.id === videoId);
    if (idx >= 0) {
      setCurrentIndex(idx);
      setElapsedSec(startSec);
      setIsPlaying(true);
    }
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

  const handleQuickReaction = (text: string) => {
    if (!currentVideo) return;
    setCommentError(null);
    onAddComment(currentVideo, text);
  };

  const isLiked = currentVideo ? likedVideoIds.includes(currentVideo.id) : false;
  const progressDuration = actualDurationSec || currentVideo?.durationSec || 0;
  const progressPct =
    progressDuration > 0
      ? Math.min(100, Math.round((elapsedSec / progressDuration) * 100))
      : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Rail: Interest Classification & Category Filters */}
      <aside className="lg:col-span-3 space-y-5">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Fil personnalisé
            </h2>
            <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Profil actif : <span className="font-semibold text-slate-900">{activeProfile.name}</span>
            {' · '}
            {strictWhitelistMode ? 'Liste blanche parentale' : `Âge ${activeProfile.ageBracket}`}
          </p>

          {/* Language Switcher */}
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Languages className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Langue des vidéos</span>
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Langue d'affichage">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onChangeDisplayLanguage(lang.code)}
                  className={`py-1 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    displayLanguage === lang.code
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Classification Filter: Éducatif vs Divertissant */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-700">
              Intérêt du contenu
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filtrer par intérêt">
              {(
                [
                  { id: 'all', label: 'Tout' },
                  { id: 'educatif', label: 'Éducatif' },
                  { id: 'divertissant', label: 'Loisirs' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeInterestFilter(opt.id);
                    setCurrentIndex(0);
                  }}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    interestFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1" role="group" aria-label="Filtrer par catégorie">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setCurrentIndex(0);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap truncate ${
                selectedCategory === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Pour toi ({rankedVideos.filter((r) => matchesContentNature(r.video, interestFilter)).length})
            </button>
            {ALL_CATEGORIES.map((category) => {
              const count = rankedVideos.filter(
                (r) => r.video.category === category && matchesContentNature(r.video, interestFilter),
              ).length;
              const disabled = count === 0;
              return (
                <button
                  key={category}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setSelectedCategory(category);
                    setCurrentIndex(0);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                    selectedCategory === category
                      ? 'bg-blue-600 text-white font-medium'
                      : disabled
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{category}</span>
                  <span className="text-xs tabular-nums opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {resumeDevice && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-slate-900">
              <MonitorSmartphone className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold">Reprise multi-appareils</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vu sur <span className="font-medium text-slate-900">{resumeDevice.deviceName}</span>
              {' · '}
              <span className="tabular-nums">0:{String(resumeDevice.lastPositionSec).padStart(2, '0')}</span>
            </p>
            <p className="text-xs font-medium text-slate-800 truncate">
              {resumeDevice.lastVideoTitle}
            </p>
            <button
              type="button"
              onClick={() => handleJumpToVideo(resumeDevice.lastVideoId, resumeDevice.lastPositionSec)}
              className="w-full py-2 px-3 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors"
            >
              Reprendre ici
            </button>
          </section>
        )}
      </aside>

      {/* Center Stage: Vertical 9:16 Short Video Player */}
      <section className="lg:col-span-5 flex flex-col items-center">
        {currentVideo ? (
          <div className="w-full max-w-[380px] space-y-3">
            <div className="relative aspect-[9/16] w-full bg-slate-950 rounded-3xl overflow-hidden border border-slate-200 shadow-sm">
              {showEmbedFrame && currentVideo.embedUrl ? (
                <iframe
                  key={currentVideo.id}
                  src={currentVideo.embedUrl}
                  title={currentVideo.title}
                  className="w-full h-full border-0"
                  loading="eager"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen; web-share"
                  allowFullScreen
                  sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                />
              ) : currentVideo.localVideoUrl ? (
                <video
                  ref={videoElementRef}
                  src={/\.m3u8(?:$|\?)/i.test(currentVideo.localVideoUrl) && Hls.isSupported()
                    ? undefined
                    : currentVideo.localVideoUrl}
                  autoPlay={isPlaying}
                  loop={false}
                  muted={musicMuted}
                  playsInline
                  preload="auto"
                  onLoadedMetadata={(event) => {
                    const duration = event.currentTarget.duration;
                    if (Number.isFinite(duration) && duration > 0) {
                      setActualDurationSec(Math.floor(duration));
                    }
                  }}
                  onCanPlay={(event) => {
                    if (isPlaying) {
                      void event.currentTarget.play().catch(() => setIsPlaying(false));
                    }
                  }}
                  onTimeUpdate={(event) => {
                    const position = Math.floor(event.currentTarget.currentTime);
                    setElapsedSec(position);
                    if (position >= lastSyncedPositionRef.current + 8) {
                      lastSyncedPositionRef.current = position;
                      onSyncDevicePosition(currentVideo, position);
                    }
                  }}
                  onEnded={(event) => {
                    const duration = Number.isFinite(event.currentTarget.duration)
                      ? Math.floor(event.currentTarget.duration)
                      : elapsedSec;
                    onLogWatch(currentVideo, duration, true);
                    onSyncDevicePosition(currentVideo, 0);
                    setElapsedSec(0);
                  }}
                  onError={() => {
                    setPlaybackError('Le format ou le serveur ne permet pas la lecture de ce média dans KidTok.');
                    setIsPlaying(false);
                  }}
                  style={{ filter: effectiveFilter.cssFilter }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="relative w-full h-full">
                  {currentVideo.thumbnailUrl ? (
                    <img
                      src={currentVideo.thumbnailUrl}
                      alt={currentVideo.title}
                      referrerPolicy="no-referrer"
                      style={{
                        filter: effectiveFilter.cssFilter,
                        transform: isPlaying ? 'scale(1.04)' : 'scale(1)',
                        transition: 'transform 6s ease-out, filter 200ms ease',
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      style={{ filter: effectiveFilter.cssFilter }}
                      className="w-full h-full bg-gradient-to-br from-slate-800 via-blue-900 to-slate-900 flex items-center justify-center p-6 text-center"
                    >
                      <p className="text-white text-lg font-display font-semibold">
                        {currentVideo.title}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {playbackError && (
                <div role="alert" className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/90 p-6 text-center">
                  <div className="max-w-xs space-y-2">
                    <p className="text-sm font-semibold text-white">Lecture indisponible</p>
                    <p className="text-xs leading-relaxed text-slate-200">{playbackError}</p>
                  </div>
                </div>
              )}

              {/* Contrast Scrim */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/90 via-black/60 to-transparent" />

              {/* Top Overlay Controls */}
              <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                {!showEmbedFrame && (
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Mettre en pause' : 'Lire la vidéo'}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/75 transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                )}

                <div className="flex items-center gap-2">
                  {currentVideo.embedUrl && (
                    <button
                      type="button"
                      onClick={() => setShowEmbedFrame((s) => !s)}
                      className="min-h-[40px] px-3 rounded-full bg-black/55 text-white text-xs font-medium backdrop-blur-sm hover:bg-black/75 transition-colors whitespace-nowrap"
                    >
                      {showEmbedFrame ? 'Aperçu KidTok' : 'Lecteur intégré'}
                    </button>
                  )}
                  {!showEmbedFrame && (
                    <button
                      type="button"
                      onClick={() => setMusicMuted((m) => !m)}
                      aria-label={musicMuted ? 'Activer la musique dynamique' : 'Couper la musique'}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/75 transition-colors"
                    >
                      {musicMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Optional Screen Overlay Caption */}
              {currentVideo.overlayText && !showEmbedFrame && (
                <div className="pointer-events-none absolute top-16 inset-x-6 flex justify-center">
                  <p className="px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-medium backdrop-blur-sm text-center">
                    {currentVideo.overlayText}
                  </p>
                </div>
              )}

              {/* Bottom Info & Progress */}
              {!showEmbedFrame && localizedCurrent && (
                <div
                  dir={displayLanguage === 'ar' ? 'rtl' : 'ltr'}
                  className="absolute bottom-0 inset-x-0 p-4 space-y-2 text-white"
                >
                  <div className="text-xs text-slate-200 flex flex-wrap items-center gap-1.5">
                    <span>{activeEntry?.reason}</span>
                    <span aria-hidden="true">·</span>
                    <span>{CONTENT_NATURE_LABEL[currentVideo.contentNature]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getPlatformDisplayName(currentVideo.platform)}</span>
                  </div>
                  <h2 className="text-lg font-display font-semibold leading-snug text-balance">
                    {localizedCurrent.title}
                  </h2>
                  {localizedCurrent.description && (
                    <p className="text-xs text-slate-200/90 leading-snug line-clamp-2">
                      {localizedCurrent.description}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-xs text-slate-200">
                    <span>{currentVideo.creatorName}</span>
                    <span className="font-mono tabular-nums">
                      0:{String(elapsedSec).padStart(2, '0')} / 0:{String(actualDurationSec || currentVideo.durationSec).padStart(2, '0')}
                    </span>
                  </div>
                  {activeTrack.id !== 'none' && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-200">
                      <Music className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {activeTrack.title} · {activeTrack.bpm} BPM
                      </span>
                    </div>
                  )}
                  <div className="h-1 w-full bg-white/25 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Player Action Bar & Live Filter Tester */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleNavigate(-1)}
                    aria-label="Vidéo précédente"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate(1)}
                    aria-label="Vidéo suivante"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono tabular-nums text-slate-500 px-1">
                    {safeIndex + 1} / {filteredRanked.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleLike(currentVideo)}
                    aria-label={`Aimer la vidéo (${currentVideo.likesCount})`}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      isLiked
                        ? 'bg-rose-600 text-white'
                        : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Heart className="w-4 h-4" />
                    <span className="tabular-nums">{currentVideo.likesCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onReportVideo(currentVideo);
                      setReportConfirmId(currentVideo.id);
                    }}
                    aria-label="Signaler cette vidéo"
                    className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-slate-700 hover:text-rose-700 hover:border-rose-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Signaler</span>
                  </button>
                </div>
              </div>

              {reportConfirmId === currentVideo.id && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Signalement enregistré : cette vidéo a été transmise au contrôle parental.
                </p>
              )}

              {/* Live Visual Filter Switcher (Wrapped cleanly with zero clipping) */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="flex items-center gap-1.5 font-medium text-slate-800">
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    Filtre visuel
                  </span>
                  <span>{effectiveFilter.label}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {VIDEO_FILTERS.map((flt) => {
                    const active = effectiveFilter.id === flt.id;
                    return (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => setPreviewFilterId(flt.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {flt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[380px] bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Aucune vidéo disponible pour ce filtre
            </h2>
            <p className="text-sm text-slate-600">
              {strictWhitelistMode
                ? 'Le mode Liste blanche stricte est actif. Demandez au parent d’autoriser des vidéos dans le Contrôle parental.'
                : 'Changez de catégorie ou de filtre d’intérêt.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                onChangeInterestFilter('all');
              }}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
            >
              Voir toutes les vidéos
            </button>
          </div>
        )}
      </section>

      {/* Right Column: Safe Community Comments & Source Info */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Espace communautaire modéré
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {videoComments.length} avis
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Protection mineurs active : liens externes, coordonnées personnelles et propos blessants sont automatiquement bloqués.
          </p>

          {currentVideo && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REACTIONS.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => handleQuickReaction(phrase)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
                  >
                    {phrase}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmitComment} className="space-y-2">
                <label htmlFor="safe-comment-input" className="sr-only">
                  Ajouter un commentaire bienveillant
                </label>
                <div className="flex gap-2">
                  <input
                    id="safe-comment-input"
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Écrire un commentaire bienveillant..."
                    maxLength={240}
                    className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    aria-label="Envoyer le commentaire"
                    className="min-h-[40px] px-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                {commentError && (
                  <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {commentError}
                  </p>
                )}
              </form>

              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {videoComments.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">
                    Soyez le premier à encourager ce créateur !
                  </p>
                ) : (
                  videoComments.map((comment) => (
                    <div key={comment.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">
                          {comment.authorName}
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          {new Date(comment.createdAtMs).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">{comment.text}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {currentVideo && currentVideo.sourceUrl && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Source centralisée
            </h3>
            <p className="text-xs text-slate-600">
              Importée depuis {getPlatformDisplayName(currentVideo.platform)} · {CONTENT_NATURE_LABEL[currentVideo.contentNature]}.
            </p>
            <a
              href={currentVideo.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
            >
              <span>Ouvrir la source originale</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </section>
        )}
      </aside>
    </div>
  );
};
