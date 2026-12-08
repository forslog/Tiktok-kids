import React, { useEffect, useRef, useState } from 'react';
import { Camera, Film, Music, Sparkles, Upload, Volume2, VolumeX } from 'lucide-react';
import { ALL_CATEGORIES, MUSIC_TRACKS, VIDEO_FILTERS } from '../data/presets';
import {
  AgeBracket,
  FamilyProfile,
  FilterId,
  MusicTrackId,
  VideoCategory,
  VideoItem,
} from '../types';
import { musicEngine } from '../utils/audioEngine';
import { moderateVideoSubmission } from '../utils/moderation';

interface VideoEditorViewProps {
  activeProfile: FamilyProfile;
  onPublishVideo: (video: VideoItem, statusMessage: string) => void;
  darkTheme?: boolean;
}

const STUDIO_THEMES: {
  id: NonNullable<VideoItem['sceneTheme']>;
  label: string;
  poster: string;
}[] = [
  {
    id: 'cosmos',
    label: 'Atelier Cosmos',
    poster: '/src/assets/images/video_poster_science_space_1796733469054.jpg',
  },
  {
    id: 'origami',
    label: 'Art & Origami',
    poster: '/src/assets/images/video_poster_origami_art_1796733470891.jpg',
  },
  {
    id: 'robot',
    label: 'Labo Robotique',
    poster: '/src/assets/images/video_poster_coding_robot_1796733471553.jpg',
  },
  {
    id: 'smoothie',
    label: 'Cuisine Fraîche',
    poster: '/src/assets/images/video_poster_culinary_smoothie_1796733472683.jpg',
  },
  {
    id: 'skate',
    label: 'Action Sport',
    poster: '/src/assets/images/video_poster_skate_tricks_1796733469960.jpg',
  },
];

export const VideoEditorView: React.FC<VideoEditorViewProps> = ({
  activeProfile,
  onPublishVideo,
  darkTheme = false,
}) => {
  const [sourceMode, setSourceMode] = useState<'scene' | 'file' | 'camera'>('scene');
  const [selectedTheme, setSelectedTheme] = useState(STUDIO_THEMES[0]);
  const [localVideoUrl, setLocalVideoUrl] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [overlayText, setOverlayText] = useState('');
  const [category, setCategory] = useState<VideoCategory>('Sciences');
  const [ageBracket, setAgeBracket] = useState<AgeBracket>(
    activeProfile.ageBracket === '18+' ? '10-13' : activeProfile.ageBracket,
  );
  const [durationSec, setDurationSec] = useState(25);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [filterId, setFilterId] = useState<FilterId>('solaire');
  const [musicTrackId, setMusicTrackId] = useState<MusicTrackId>('energie_pop');
  const [isAudioPreviewOn, setIsAudioPreviewOn] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const currentFilter =
    VIDEO_FILTERS.find((f) => f.id === filterId) || VIDEO_FILTERS[0];

  useEffect(() => {
    if (!isAudioPreviewOn || musicTrackId === 'none') {
      musicEngine.stop();
      return;
    }
    musicEngine.start(musicTrackId, 0.16);
    return () => musicEngine.stop();
  }, [isAudioPreviewOn, musicTrackId]);

  useEffect(() => {
    if (sourceMode !== 'camera') {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Caméra indisponible dans ce navigateur.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError(
          'Accès caméra refusé ou aucun capteur détecté. Utilisez une scène studio ou un fichier vidéo.',
        );
      }
    }
    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [sourceMode]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
    }
    const url = URL.createObjectURL(file);
    setLocalVideoUrl(url);
    setSourceMode('file');
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const check = moderateVideoSubmission({
      title,
      overlayText,
      durationSec,
      ageBracket,
      authorRole: activeProfile.role,
    });

    if (!check.accepted) {
      setFeedback({
        type: 'error',
        text: check.reason || 'Publication refusée par la modération.',
      });
      return;
    }

    const newVideo: VideoItem = {
      id: `vid-studio-${Date.now()}`,
      title: title.trim(),
      creatorName: activeProfile.name,
      platform: 'lumiclip',
      sourceUrl: '',
      embedUrl: '',
      thumbnailUrl: selectedTheme.poster,
      localVideoUrl: sourceMode === 'file' ? localVideoUrl : undefined,
      category,
      ageBracket,
      durationSec,
      filterId,
      musicTrackId,
      overlayText: overlayText.trim(),
      moderationStatus: check.status,
      likesCount: 0,
      viewsCount: 1,
      isEducational: category === 'Sciences' || category === 'Code & Robotique',
      contentNature:
        category === 'Sciences' || category === 'Code & Robotique'
          ? 'educatif'
          : category === 'Art & DIY' || category === 'Cuisine'
          ? 'mixte'
          : 'divertissant',
      sceneTheme: selectedTheme.id,
      createdAtMs: Date.now(),
    };

    const msg =
      check.status === 'pending'
        ? 'Création enregistrée et envoyée en validation parentale.'
        : 'Vidéo publiée immédiatement dans le flux KidTok.';

    setFeedback({
      type: check.status === 'pending' ? 'warning' : 'success',
      text: msg,
    });
    setIsAudioPreviewOn(false);
    musicEngine.stop();
    onPublishVideo(newVideo, msg);
    setTitle('');
    setOverlayText('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Live 9:16 Preview Stage */}
      <section className="lg:col-span-5 flex flex-col items-center space-y-4">
        <div className="w-full max-w-[340px] aspect-[9/16] bg-slate-950 rounded-3xl overflow-hidden relative border border-slate-200">
          {sourceMode === 'camera' && !cameraError ? (
            <video
              ref={cameraVideoRef}
              autoPlay
              muted
              playsInline
              style={{ filter: currentFilter.cssFilter }}
              className="w-full h-full object-cover"
            />
          ) : sourceMode === 'file' && localVideoUrl ? (
            <video
              src={localVideoUrl}
              autoPlay
              loop
              muted
              playsInline
              style={{ filter: currentFilter.cssFilter }}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={selectedTheme.poster}
              alt={selectedTheme.label}
              referrerPolicy="no-referrer"
              style={{ filter: currentFilter.cssFilter }}
              className="w-full h-full object-cover"
            />
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

          {overlayText.trim() && (
            <div className="pointer-events-none absolute top-14 inset-x-6 flex justify-center">
              <p className="px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-medium text-center backdrop-blur-sm">
                {overlayText}
              </p>
            </div>
          )}

          <div className="absolute bottom-4 inset-x-4 text-white space-y-1">
            <p className="text-xs text-slate-200">
              {category} · {ageBracket} ans · Filtre {currentFilter.label}
            </p>
            <p className="text-base font-display font-semibold truncate">
              {title.trim() || 'Aperçu de votre création'}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-300">
              Découpe : 0:{String(trimStartSec).padStart(2, '0')} → 0:{String(Math.min(60, trimStartSec + durationSec)).padStart(2, '0')} ({durationSec}s)
            </p>
          </div>
        </div>

        {cameraError && sourceMode === 'camera' && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 max-w-[340px]">
            {cameraError}
          </p>
        )}
      </section>

      {/* Right: Studio Controls */}
      <section
        className={`lg:col-span-7 border rounded-2xl p-6 space-y-6 ${
          darkTheme
            ? 'bg-zinc-950 border-white/10 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="space-y-1">
          <h1
            className={`text-2xl font-display font-semibold ${
              darkTheme ? 'text-white' : 'text-slate-900'
            }`}
          >
            Studio de création intégré
          </h1>
          <p className={`text-sm ${darkTheme ? 'text-zinc-400' : 'text-slate-600'}`}>
            Montez votre courte vidéo (60 s max), appliquez un filtre, mixez une musique libre de droits et publiez en toute sécurité.
          </p>
        </div>

        {/* Source Selector */}
        <div className="space-y-2">
          <span className={`block text-xs font-semibold ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
            1. Source vidéo
          </span>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSourceMode('scene')}
              className={`py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                sourceMode === 'scene'
                  ? darkTheme
                    ? 'bg-[#FE2C55] text-white border-[#FE2C55]'
                    : 'bg-slate-900 text-white border-slate-900'
                  : darkTheme
                  ? 'bg-zinc-900 text-zinc-200 border-white/15 hover:bg-zinc-800'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Scène Studio</span>
            </button>
            <label className={`py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
              sourceMode === 'file'
                ? darkTheme
                  ? 'bg-[#FE2C55] text-white border-[#FE2C55]'
                  : 'bg-slate-900 text-white border-slate-900'
                : darkTheme
                ? 'bg-zinc-900 text-zinc-200 border-white/15 hover:bg-zinc-800'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}>
              <Upload className="w-3.5 h-3.5" />
              <span>Fichier MP4</span>
              <input
                type="file"
                accept="video/*"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setSourceMode('camera')}
              className={`py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                sourceMode === 'camera'
                  ? darkTheme
                    ? 'bg-[#FE2C55] text-white border-[#FE2C55]'
                    : 'bg-slate-900 text-white border-slate-900'
                  : darkTheme
                  ? 'bg-zinc-900 text-zinc-200 border-white/15 hover:bg-zinc-800'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Caméra</span>
            </button>
          </div>

          {sourceMode === 'scene' && (
            <div className="flex flex-wrap gap-2 pt-1">
              {STUDIO_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setSelectedTheme(theme)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    selectedTheme.id === theme.id
                      ? 'bg-blue-600 text-white'
                      : darkTheme
                      ? 'bg-zinc-900 text-zinc-300 border border-white/10 hover:bg-zinc-800'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handlePublish} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="studio-title" className={`block text-xs font-semibold mb-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                Titre de la vidéo *
              </label>
              <input
                id="studio-title"
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex : Expérience volcan au bicarbonate"
                className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                  darkTheme
                    ? 'bg-zinc-900 border-white/15 text-white placeholder:text-zinc-500'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              />
            </div>

            <div>
              <label htmlFor="studio-overlay" className={`block text-xs font-semibold mb-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                Texte incrusté à l’écran
              </label>
              <input
                id="studio-overlay"
                type="text"
                maxLength={100}
                value={overlayText}
                onChange={(e) => setOverlayText(e.target.value)}
                placeholder="Ex : Étape 1 : Mélanger"
                className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                  darkTheme
                    ? 'bg-zinc-900 border-white/15 text-white placeholder:text-zinc-500'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="studio-category" className={`block text-xs font-semibold mb-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                Catégorie
              </label>
              <select
                id="studio-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as VideoCategory)}
                className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                  darkTheme
                    ? 'bg-zinc-900 border-white/15 text-white'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="studio-age" className={`block text-xs font-semibold mb-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                Tranche d’âge adaptée
              </label>
              <select
                id="studio-age"
                value={ageBracket}
                onChange={(e) => setAgeBracket(e.target.value as AgeBracket)}
                className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                  darkTheme
                    ? 'bg-zinc-900 border-white/15 text-white'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <option value="6-9">6 à 9 ans</option>
                <option value="10-13">10 à 13 ans</option>
                <option value="14-17">14 à 17 ans</option>
              </select>
            </div>
          </div>

          {/* Trim & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="studio-trim-start" className={`flex justify-between text-xs font-semibold mb-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                <span>Point de départ</span>
                <span className="font-mono tabular-nums">{trimStartSec}s</span>
              </label>
              <input
                id="studio-trim-start"
                type="range"
                min={0}
                max={30}
                value={trimStartSec}
                onChange={(e) => setTrimStartSec(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <label htmlFor="studio-duration" className={`flex justify-between text-xs font-semibold mb-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                <span>Durée finale (max 60s)</span>
                <span className="font-mono tabular-nums">{durationSec}s</span>
              </label>
              <input
                id="studio-duration"
                type="range"
                min={5}
                max={60}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          {/* Visual Filters */}
          <div className="space-y-2">
            <span className={`block text-xs font-semibold ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
              2. Filtre visuel
            </span>
            <div className="flex flex-wrap gap-2">
              {VIDEO_FILTERS.map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setFilterId(flt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    filterId === flt.id
                      ? 'bg-blue-600 text-white'
                      : darkTheme
                      ? 'bg-zinc-900 text-zinc-300 border border-white/10 hover:bg-zinc-800'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Music */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="studio-music" className={`text-xs font-semibold flex items-center gap-1.5 ${darkTheme ? 'text-zinc-300' : 'text-slate-700'}`}>
                <Music className="w-3.5 h-3.5" aria-hidden="true" />
                <span>3. Musique dynamique</span>
              </label>
              <button
                type="button"
                onClick={() => setIsAudioPreviewOn((v) => !v)}
                className={`text-xs font-medium hover:underline flex items-center gap-1 ${darkTheme ? 'text-[#25F4EE]' : 'text-blue-600'}`}
              >
                {isAudioPreviewOn ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Arrêter l’aperçu audio</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Écouter la piste</span>
                  </>
                )}
              </button>
            </div>
            <select
              id="studio-music"
              value={musicTrackId}
              onChange={(e) => setMusicTrackId(e.target.value as MusicTrackId)}
              className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                darkTheme
                  ? 'bg-zinc-900 border-white/15 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {MUSIC_TRACKS.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.title} {track.bpm > 0 ? `(${track.bpm} BPM)` : ''}
                </option>
              ))}
            </select>
          </div>

          {feedback && (
            <p
              role="status"
              className={`text-xs rounded-lg px-3 py-2.5 border ${
                feedback.type === 'error'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : feedback.type === 'warning'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className={`flex items-center justify-between pt-2 border-t ${darkTheme ? 'border-white/10' : 'border-slate-100'}`}>
            <span className={`text-xs ${darkTheme ? 'text-zinc-400' : 'text-slate-500'}`}>
              {activeProfile.role === 'child'
                ? 'Profil enfant : validation parentale requise avant diffusion.'
                : 'Profil parent : publication approuvée directement.'}
            </span>
            <button
              type="submit"
              className={`px-5 py-2.5 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                darkTheme ? 'bg-[#FE2C55] hover:bg-[#e5234a]' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Publier dans KidTok</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
