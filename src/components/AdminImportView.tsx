import React, { useState } from 'react';
import { CheckCircle2, Globe, Link2, Plus, Trash2 } from 'lucide-react';
import { ALL_CATEGORIES, CONTENT_NATURE_LABEL } from '../data/presets';
import {
  AgeBracket,
  ContentNature,
  ModerationStatus,
  PlatformId,
  VideoCategory,
  VideoItem,
} from '../types';
import { moderateText } from '../utils/moderation';
import { suggestContentNature } from '../utils/pairing';
import { getPlatformDisplayName } from '../utils/platformParser';
import { matchesContentNature } from '../utils/recommendations';

interface AdminImportViewProps {
  videos: VideoItem[];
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
  onImportVideo,
  onModerateVideo,
  onUpdateContentNature,
  onDeleteVideo,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResolvedPreview | null>(null);

  const [customTitle, setCustomTitle] = useState('');
  const [category, setCategory] = useState<VideoCategory>('Sciences');
  const [contentNature, setContentNature] = useState<ContentNature>('educatif');
  const [ageBracket, setAgeBracket] = useState<AgeBracket>('10-13');
  const [durationSec, setDurationSec] = useState(45);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [interestFilter, setInterestFilter] = useState<'all' | Exclude<ContentNature, 'mixte'>>('all');

  const handleResolveUrl = async (targetUrl?: string) => {
    const raw = (targetUrl ?? urlInput).trim();
    if (!raw) {
      setResolveError('Collez une URL YouTube, TikTok, Instagram, Facebook ou Snapchat.');
      return;
    }

    setResolving(true);
    setResolveError(null);
    setImportSuccess(null);

    try {
      const response = await fetch('/api/resolve-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw }),
      });
      const data = await response.json();
      if (!response.ok) {
        setResolveError(data.error || 'Impossible de résoudre cette URL.');
        setPreview(null);
      } else {
        const resolved = data as ResolvedPreview;
        setPreview(resolved);
        setCustomTitle(resolved.title || '');
        setContentNature(suggestContentNature(category, resolved.title || ''));
      }
    } catch {
      setResolveError('Erreur réseau lors de l’analyse du lien vidéo.');
      setPreview(null);
    } finally {
      setResolving(false);
    }
  };

  const handleCategoryChange = (nextCategory: VideoCategory) => {
    setCategory(nextCategory);
    setContentNature(suggestContentNature(nextCategory, customTitle));
  };

  const handleConfirmImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;

    const finalTitle = customTitle.trim() || preview.title;
    const mod = moderateText(finalTitle);
    if (!mod.allowed) {
      setResolveError(mod.reason || 'Le titre contient un terme bloqué par la modération.');
      return;
    }

    const imported: VideoItem = {
      id: `vid-ext-${preview.platform}-${Date.now()}`,
      title: finalTitle,
      creatorName: preview.creatorName,
      platform: preview.platform,
      sourceUrl: preview.canonicalUrl,
      embedUrl: preview.embedUrl,
      thumbnailUrl: preview.thumbnailUrl,
      category,
      ageBracket,
      durationSec,
      filterId: 'normal',
      musicTrackId: 'none',
      overlayText: `Import ${getPlatformDisplayName(preview.platform)}`,
      moderationStatus: 'approved',
      likesCount: 0,
      viewsCount: 1,
      isEducational: contentNature !== 'divertissant',
      contentNature,
      createdAtMs: Date.now(),
    };

    onImportVideo(imported);
    setImportSuccess(
      `Vidéo "${finalTitle}" (${CONTENT_NATURE_LABEL[contentNature]}) centralisée depuis ${getPlatformDisplayName(preview.platform)}.`,
    );
    setPreview(null);
    setUrlInput('');
    setCustomTitle('');
  };

  const filteredCatalog = videos.filter((v) => {
    if (platformFilter !== 'all' && v.platform !== platformFilter) return false;
    if (!matchesContentNature(v, interestFilter)) return false;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-display font-semibold text-slate-900">
          Administration & Centralisation Multi-Plateformes
        </h1>
        <p className="text-sm text-slate-600">
          Importez des liens vidéo depuis YouTube, Instagram, Facebook, TikTok et Snapchat, puis classez-les par intérêt éducatif ou divertissant.
        </p>
      </div>

      {/* 3-Step Ingestion Architecture Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-blue-600">01. Extraction multi-sources</p>
          <p className="text-sm font-semibold text-slate-900">
            YouTube · Instagram · Facebook · TikTok · Snapchat
          </p>
          <p className="text-xs text-slate-600">
            Validation de domaine sécurisée et résolution des métadonnées et lecteurs intégrés.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-blue-600">02. Classification par intérêt</p>
          <p className="text-sm font-semibold text-slate-900">
            Éducatif · Divertissant · Mixte
          </p>
          <p className="text-xs text-slate-600">
            Pré-classement automatique par thématique et filtrage instantané dans le fil familial.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-blue-600">03. Gouvernance mineurs</p>
          <p className="text-sm font-semibold text-slate-900">
            Tranche d’âge & Modération stricte
          </p>
          <p className="text-xs text-slate-600">
            Attribution par profil enfant et filtrage sémantique avant diffusion sur les appareils liés.
          </p>
        </div>
      </div>

      {/* Importer Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Importer et classifier une vidéo par URL
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 mr-1">Tester :</span>
            {SAMPLE_PLATFORM_LINKS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setUrlInput(sample.url);
                  void handleResolveUrl(sample.url);
                }}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-md transition-colors whitespace-nowrap"
              >
                {sample.label}
              </button>
            ))}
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
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... ou TikTok / Instagram / Facebook / Snapchat"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="button"
            disabled={resolving}
            onClick={() => void handleResolveUrl()}
            className="px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {resolving ? 'Analyse en cours...' : 'Analyser le lien'}
          </button>
        </div>

        {resolveError && (
          <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {resolveError}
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
              <div>
                <label htmlFor="admin-import-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Titre affiché aux familles *
                </label>
                <input
                  id="admin-import-title"
                  type="text"
                  required
                  maxLength={140}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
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
                  <span>Ajouter au catalogue</span>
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
                <th className="py-2.5 pr-4 font-semibold">Titre</th>
                <th className="py-2.5 pr-4 font-semibold">Plateforme</th>
                <th className="py-2.5 pr-4 font-semibold">Classification</th>
                <th className="py-2.5 pr-4 font-semibold">Catégorie</th>
                <th className="py-2.5 pr-4 font-semibold">Âge</th>
                <th className="py-2.5 pr-4 font-semibold">Statut</th>
                <th className="py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredCatalog.map((vid) => (
                <tr key={vid.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-4 font-medium text-slate-900 max-w-[260px] truncate">
                    {vid.title}
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-slate-600 whitespace-nowrap">
                    {getPlatformDisplayName(vid.platform)}
                  </td>
                  <td className="py-2.5 pr-4 text-xs whitespace-nowrap">
                    <select
                      aria-label={`Classification pour ${vid.title}`}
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
                      aria-label={`Statut de modération pour ${vid.title}`}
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
                      aria-label={`Supprimer ${vid.title}`}
                      className="p-2 text-slate-500 hover:text-rose-700 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
