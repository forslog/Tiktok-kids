import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Globe,
  Languages,
  Link2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ALL_CATEGORIES, CONTENT_NATURE_LABEL } from '../data/presets';
import { auth } from '../firebase';
import {
  AgeBracket,
  ContentNature,
  LocalizedVideoText,
  ModerationStatus,
  PlatformId,
  SupportedLanguage,
  VideoCategory,
  VideoItem,
} from '../types';
import {
  extractSupportedUrlFromText,
  getLocalizedVideoCopy,
  SUPPORTED_LANGUAGES,
} from '../utils/localization';
import { moderateText } from '../utils/moderation';
import { suggestContentNature } from '../utils/pairing';
import { getPlatformDisplayName } from '../utils/platformParser';
import { matchesContentNature } from '../utils/recommendations';
import { defaultSchoolLevelsForAgeBracket } from '../utils/schoolCurriculum';

interface AdminImportViewProps {
  videos: VideoItem[];
  displayLanguage: SupportedLanguage;
  onChangeDisplayLanguage: (lang: SupportedLanguage) => void;
  onImportVideo: (video: VideoItem) => void;
  onModerateVideo: (videoId: string, status: ModerationStatus) => void;
  onUpdateContentNature: (videoId: string, nature: ContentNature) => void;
  onDeleteVideo: (videoId: string) => void;
}

interface ResolvedPreview {
  platform: Exclude<PlatformId, 'lumiclip'>;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
  title: string;
  description: string;
  translations: Record<SupportedLanguage, LocalizedVideoText>;
  suggestedCategory: VideoCategory;
  suggestedContentNature: ContentNature;
  suggestedAgeBracket: AgeBracket;
  aiGenerated: boolean;
  aiError?: string;
  creatorName: string;
  thumbnailUrl: string;
}

const SAMPLE_PLATFORM_LINKS: { label: string; url: string }[] = [
  { label: 'YouTube', url: 'https://www.youtube.com/watch?v=0v86Yk14rf8' },
  { label: 'TikTok', url: 'https://www.tiktok.com/@sciencekids/video/7345678901234567890' },
  { label: 'Instagram', url: 'https://www.instagram.com/reel/C8xYz123AbC/' },
  { label: 'Facebook', url: 'https://www.facebook.com/reel/1234567890123' },
  { label: 'Snapchat', url: 'https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYc2hhcmU' },
];

export const AdminImportView: React.FC<AdminImportViewProps> = ({
  videos,
  displayLanguage,
  onChangeDisplayLanguage,
  onImportVideo,
  onModerateVideo,
  onUpdateContentNature,
  onDeleteVideo,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [autoPublishOnPaste, setAutoPublishOnPaste] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResolvedPreview | null>(null);
  const [editLang, setEditLang] = useState<SupportedLanguage>('fr');

  const [translationsDraft, setTranslationsDraft] = useState<
    Record<SupportedLanguage, LocalizedVideoText>
  >({
    fr: { title: '', description: '' },
    en: { title: '', description: '' },
    es: { title: '', description: '' },
    ar: { title: '', description: '' },
  });
  const [category, setCategory] = useState<VideoCategory>('Sciences');
  const [contentNature, setContentNature] = useState<ContentNature>('educatif');
  const [ageBracket, setAgeBracket] = useState<AgeBracket>('10-13');
  const [durationSec, setDurationSec] = useState(45);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [interestFilter, setInterestFilter] = useState<'all' | Exclude<ContentNature, 'mixte'>>('all');

  const buildVideoFromResolved = (
    resolved: ResolvedPreview,
    overrides?: {
      translations?: Record<SupportedLanguage, LocalizedVideoText>;
      category?: VideoCategory;
      contentNature?: ContentNature;
      ageBracket?: AgeBracket;
      durationSec?: number;
    },
  ): VideoItem => {
    const finalTranslations = overrides?.translations || resolved.translations;
    const finalTitle = finalTranslations.fr.title.trim() || resolved.title;
    const finalDescription = finalTranslations.fr.description.trim() || resolved.description;
    const finalNature = overrides?.contentNature || resolved.suggestedContentNature;
    const finalCat = overrides?.category || resolved.suggestedCategory;
    const finalAge = overrides?.ageBracket || resolved.suggestedAgeBracket;

    return {
      id: `vid-ext-${resolved.platform}-${Date.now()}`,
      title: finalTitle,
      description: finalDescription,
      translations: finalTranslations,
      creatorName: resolved.creatorName,
      platform: resolved.platform,
      sourceUrl: resolved.canonicalUrl,
      embedUrl: resolved.embedUrl,
      thumbnailUrl: resolved.thumbnailUrl,
      category: finalCat,
      ageBracket: finalAge,
      schoolLevels: defaultSchoolLevelsForAgeBracket(finalAge),
      durationSec: overrides?.durationSec || durationSec,
      filterId: 'normal',
      musicTrackId: 'none',
      overlayText: `Import ${getPlatformDisplayName(resolved.platform)}`,
      moderationStatus: 'approved',
      likesCount: 0,
      viewsCount: 1,
      isEducational: finalNature !== 'divertissant',
      contentNature: finalNature,
      createdAtMs: Date.now(),
    };
  };

  const handleResolveUrl = async (targetUrl?: string, autoPublishOverride?: boolean) => {
    const raw = (targetUrl ?? urlInput).trim();
    if (!raw) {
      setResolveError('Collez une URL YouTube, TikTok, Instagram, Facebook ou Snapchat.');
      return;
    }

    const shouldAutoPublish = autoPublishOverride ?? autoPublishOnPaste;

    setResolving(true);
    setResolveError(null);
    setAiNotice(null);
    setImportSuccess(null);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setResolveError('Connectez-vous avec le compte parent pour importer une vidéo.');
        setPreview(null);
        return;
      }
      const idToken = await currentUser.getIdToken();
      if (!idToken) {
        throw new Error('Firebase ID token unavailable');
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      };
      const response = await fetch('/api/resolve-video', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: raw }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Réponse serveur invalide (HTTP ${response.status}). Vérifiez que l’API KidTok est déployée.`);
      }
      const data = await response.json();
      if (!response.ok) {
        setResolveError(data.error || 'Impossible de résoudre cette URL.');
        setPreview(null);
      } else {
        const resolved = data as ResolvedPreview;
        if (resolved.aiError) {
          setAiNotice(
            `Traduction IA indisponible (${resolved.aiError}) : modèles multilingues de secours générés.`,
          );
        }

        const modFr = moderateText(resolved.translations.fr.title);
        if (shouldAutoPublish && modFr.allowed) {
          const imported = buildVideoFromResolved(resolved);
          onImportVideo(imported);
          setImportSuccess(
            `Vidéo publiée automatiquement depuis ${getPlatformDisplayName(resolved.platform)} avec titres et descriptions en 4 langues (FR · EN · ES · AR) : "${imported.title}".`,
          );
          setPreview(null);
          setUrlInput('');
          return;
        }

        setPreview(resolved);
        setTranslationsDraft(resolved.translations);
        setCategory(resolved.suggestedCategory);
        setContentNature(resolved.suggestedContentNature);
        setAgeBracket(resolved.suggestedAgeBracket);
        setEditLang('fr');
      }
    } catch (error) {
      setResolveError(error instanceof Error && error.message
        ? error.message
        : 'Erreur réseau lors de l’analyse du lien vidéo.');
      setPreview(null);
    } finally {
      setResolving(false);
    }
  };

  const handlePasteFromInput = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedText = e.clipboardData.getData('text');
    const extracted = extractSupportedUrlFromText(pastedText);
    if (extracted) {
      e.preventDefault();
      setUrlInput(extracted);
      void handleResolveUrl(extracted, autoPublishOnPaste);
    }
  };

  const handlePasteFromClipboardButton = async () => {
    setResolveError(null);
    if (!navigator.clipboard?.readText) {
      setResolveError('Accès direct au presse-papiers non supporté. Collez le lien (Ctrl+V) dans le champ.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const extracted = extractSupportedUrlFromText(text) || text.trim();
      if (!extracted) {
        setResolveError('Votre presse-papiers est vide.');
        return;
      }
      setUrlInput(extracted);
      void handleResolveUrl(extracted, autoPublishOnPaste);
    } catch {
      setResolveError('Autorisez l’accès au presse-papiers ou collez directement le lien dans le champ.');
    }
  };

  const handleCategoryChange = (nextCategory: VideoCategory) => {
    setCategory(nextCategory);
    setContentNature(suggestContentNature(nextCategory, translationsDraft.fr.title));
  };

  const handleConfirmImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;

    const finalTitle = translationsDraft.fr.title.trim() || preview.title;
    const mod = moderateText(finalTitle);
    if (!mod.allowed) {
      setResolveError(mod.reason || 'Le titre contient un terme bloqué par la modération.');
      return;
    }

    const imported = buildVideoFromResolved(preview, {
      translations: translationsDraft,
      category,
      contentNature,
      ageBracket,
      durationSec,
    });

    onImportVideo(imported);
    setImportSuccess(
      `Vidéo "${imported.title}" (${CONTENT_NATURE_LABEL[contentNature]}) publiée en 4 langues (FR · EN · ES · AR) depuis ${getPlatformDisplayName(preview.platform)}.`,
    );
    setPreview(null);
    setUrlInput('');
  };

  const filteredCatalog = videos.filter((v) => {
    if (platformFilter !== 'all' && v.platform !== platformFilter) return false;
    if (!matchesContentNature(v, interestFilter)) return false;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-display font-semibold text-slate-900">
            Publication en 1 Collage & Centralisation Multi-Plateformes
          </h1>
          <p className="text-sm text-slate-600">
            Collez simplement un lien copié depuis YouTube, TikTok, Instagram, Facebook ou Snapchat : les titres et descriptions multilingues sont générés automatiquement.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-slate-200 p-1 rounded-lg self-start" role="group" aria-label="Langue d'affichage du catalogue">
          <Languages className="w-3.5 h-3.5 text-slate-500 ml-1.5" aria-hidden="true" />
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => onChangeDisplayLanguage(lang.code)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                displayLanguage === lang.code
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Importer Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Coller un lien vidéo pour publier
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={autoPublishOnPaste}
              onClick={() => setAutoPublishOnPaste((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                autoPublishOnPaste
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {autoPublishOnPaste
                  ? 'Publication auto au collage : Active'
                  : 'Publication auto : Aperçu avant ajout'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500">Tester :</span>
              {SAMPLE_PLATFORM_LINKS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setUrlInput(sample.url);
                    void handleResolveUrl(sample.url, autoPublishOnPaste);
                  }}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-md transition-colors whitespace-nowrap"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="admin-url-input" className="sr-only">
            URL de la vidéo à importer
          </label>
          <div className="relative flex-1">
            <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="admin-url-input"
              type="url"
              value={urlInput}
              onPaste={handlePasteFromInput}
              onChange={(e) => {
                const next = e.target.value;
                setUrlInput(next);
              }}
              placeholder="Collez ici le lien copié (YouTube, TikTok, Instagram, Facebook, Snapchat)..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="button"
            disabled={resolving}
            onClick={() => void handlePasteFromClipboardButton()}
            className="px-3.5 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <span>Coller & analyser</span>
          </button>
          <button
            type="button"
            disabled={resolving}
            onClick={() => void handleResolveUrl()}
            className="px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {resolving ? 'Génération multilingue...' : autoPublishOnPaste ? 'Publier le lien' : 'Analyser le lien'}
          </button>
        </div>

        {resolveError && (
          <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {resolveError}
          </p>
        )}

        {aiNotice && (
          <p role="status" className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            {aiNotice}
          </p>
        )}

        {importSuccess && (
          <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{importSuccess}</span>
          </p>
        )}

        {preview && (
          <form
            onSubmit={handleConfirmImport}
            className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
          >
            <div className="md:col-span-4 space-y-2">
              <div className="aspect-video bg-slate-100 rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center">
                {preview.thumbnailUrl ? (
                  <img
                    src={preview.thumbnailUrl}
                    alt={preview.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-medium text-slate-600 px-4 text-center">
                    Lecteur intégré {getPlatformDisplayName(preview.platform)} prêt ({preview.videoId})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Source : {getPlatformDisplayName(preview.platform)} · {preview.creatorName}
              </p>
            </div>

            <div className="md:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Titres & descriptions multilingues générés automatiquement
                </span>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setEditLang(lang.code)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        editLang === lang.code
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>

              <div dir={editLang === 'ar' ? 'rtl' : 'ltr'} className="space-y-3">
                <div>
                  <label htmlFor="admin-import-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    Titre ({editLang.toUpperCase()}) *
                  </label>
                  <input
                    id="admin-import-title"
                    type="text"
                    required
                    maxLength={140}
                    value={translationsDraft[editLang].title}
                    onChange={(e) =>
                      setTranslationsDraft((prev) => ({
                        ...prev,
                        [editLang]: { ...prev[editLang], title: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="admin-import-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                    Description ({editLang.toUpperCase()})
                  </label>
                  <textarea
                    id="admin-import-desc"
                    rows={2}
                    maxLength={280}
                    value={translationsDraft[editLang].description}
                    onChange={(e) =>
                      setTranslationsDraft((prev) => ({
                        ...prev,
                        [editLang]: { ...prev[editLang], description: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="admin-import-nature" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Classification
                  </label>
                  <select
                    id="admin-import-nature"
                    value={contentNature}
                    onChange={(e) => setContentNature(e.target.value as ContentNature)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="educatif">Éducatif</option>
                    <option value="divertissant">Divertissant</option>
                    <option value="mixte">Éducatif & Divertissant</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-import-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Catégorie
                  </label>
                  <select
                    id="admin-import-cat"
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as VideoCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {ALL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-import-age" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tranche d’âge
                  </label>
                  <select
                    id="admin-import-age"
                    value={ageBracket}
                    onChange={(e) => setAgeBracket(e.target.value as AgeBracket)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="6-9">6 à 9 ans</option>
                    <option value="10-13">10 à 13 ans</option>
                    <option value="14-17">14 à 17 ans</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-import-dur" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Durée (sec)
                  </label>
                  <input
                    id="admin-import-dur"
                    type="number"
                    min={5}
                    max={300}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Math.max(5, Number(e.target.value) || 30))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publier en 4 langues</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Centralized Catalog Management with Dual Filters */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            Catalogue centralisé ({filteredCatalog.length})
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Filtrer le catalogue par intérêt">
              {(
                [
                  { id: 'all', label: 'Tous intérêts' },
                  { id: 'educatif', label: 'Éducatif' },
                  { id: 'divertissant', label: 'Divertissant' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setInterestFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    interestFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Filtrer le catalogue par plateforme">
              {(
                ['all', 'lumiclip', 'youtube', 'tiktok', 'instagram', 'facebook', 'snapchat'] as const
              ).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    platformFilter === plat
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {plat === 'all' ? 'Toutes' : getPlatformDisplayName(plat)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">Titre & Description ({displayLanguage.toUpperCase()})</th>
                <th className="py-2.5 pr-4 font-semibold">Plateforme</th>
                <th className="py-2.5 pr-4 font-semibold">Langues</th>
                <th className="py-2.5 pr-4 font-semibold">Classification</th>
                <th className="py-2.5 pr-4 font-semibold">Catégorie</th>
                <th className="py-2.5 pr-4 font-semibold">Âge</th>
                <th className="py-2.5 pr-4 font-semibold">Statut</th>
                <th className="py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredCatalog.map((vid) => {
                const copy = getLocalizedVideoCopy(vid, displayLanguage);
                const langCount = vid.translations
                  ? Object.keys(vid.translations).length
                  : 1;
                return (
                  <tr key={vid.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 max-w-[280px]" dir={displayLanguage === 'ar' ? 'rtl' : 'ltr'}>
                      <p className="font-medium text-slate-900 truncate">{copy.title}</p>
                      <p className="text-xs text-slate-500 truncate">{copy.description}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      {getPlatformDisplayName(vid.platform)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {langCount}/4
                    </td>
                    <td className="py-2.5 pr-4 text-xs whitespace-nowrap">
                      <select
                        aria-label={`Classification pour ${copy.title}`}
                        value={vid.contentNature}
                        onChange={(e) =>
                          onUpdateContentNature(vid.id, e.target.value as ContentNature)
                        }
                        className="px-2 py-1 border border-slate-200 rounded-md bg-white text-xs"
                      >
                        <option value="educatif">Éducatif</option>
                        <option value="divertissant">Divertissant</option>
                        <option value="mixte">Mixte</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      {vid.category}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {vid.ageBracket} ans
                    </td>
                    <td className="py-2.5 pr-4 text-xs whitespace-nowrap">
                      <select
                        aria-label={`Statut de modération pour ${copy.title}`}
                        value={vid.moderationStatus}
                        onChange={(e) =>
                          onModerateVideo(vid.id, e.target.value as ModerationStatus)
                        }
                        className="px-2 py-1 border border-slate-200 rounded-md bg-white text-xs"
                      >
                        <option value="approved">Approuvé</option>
                        <option value="pending">En attente</option>
                        <option value="blocked">Bloqué</option>
                      </select>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteVideo(vid.id)}
                        aria-label={`Supprimer ${copy.title}`}
                        className="p-2 text-slate-500 hover:text-rose-700 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
