import React, { useMemo, useState } from 'react';
import { BookOpen, Download, GraduationCap } from 'lucide-react';
import { DISCOVER_ASSESSMENTS, DISCOVER_COURSES } from '../data/learningResources';
import { ActivityLogItem, FamilyProfile, ProfileLearningProgress } from '../types';
import { computeActivitySummary, exportActivityCsv } from '../utils/reports';

interface ActivityReportsViewProps {
  logs: ActivityLogItem[];
  profiles: FamilyProfile[];
}

const ACTION_LABEL: Record<ActivityLogItem['action'], string> = {
  watch: 'Lecture',
  like: 'Mention J’aime',
  comment: 'Commentaire',
  report: 'Signalement',
  moderation: 'Blocage modération',
};

export const ActivityReportsView: React.FC<ActivityReportsViewProps> = ({
  logs,
  profiles,
}) => {
  const [selectedProfileId, setSelectedProfileId] = useState<string>('all');

  const summary = useMemo(
    () => computeActivitySummary(logs, selectedProfileId),
    [logs, selectedProfileId],
  );

  const filteredLogs = useMemo(() => {
    if (selectedProfileId === 'all') return logs;
    return logs.filter((l) => l.profileId === selectedProfileId);
  }, [logs, selectedProfileId]);

  const learningProgressByProfile = useMemo(() => {
    try {
      const raw = localStorage.getItem('kidtok_learning_progress_v1');
      if (!raw) return {} as Record<string, ProfileLearningProgress>;
      return JSON.parse(raw) as Record<string, ProfileLearningProgress>;
    } catch {
      return {} as Record<string, ProfileLearningProgress>;
    }
  }, [logs]);

  const visibleChildProfiles = useMemo(() => {
    const children = profiles.filter((p) => p.role === 'child');
    if (selectedProfileId === 'all') return children;
    return children.filter((c) => c.id === selectedProfileId);
  }, [profiles, selectedProfileId]);

  const handleDownloadCsv = () => {
    const csv = exportActivityCsv(filteredLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `kidtok-rapport-activite-${selectedProfileId}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold text-slate-900">
            Rapports d’activité détaillés
          </h1>
          <p className="text-sm text-slate-600">
            Suivi du temps d’écran, des thématiques consultées, de la continuité multi-appareils et des événements de modération.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="report-profile-filter" className="sr-only">
            Filtrer les rapports par profil
          </label>
          <select
            id="report-profile-filter"
            value={selectedProfileId}
            onChange={(e) => setSelectedProfileId(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">Tous les profils</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Exporter CSV</span>
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Temps de visionnage</p>
          <p className="text-2xl font-display font-semibold text-slate-900 tabular-nums">
            {summary.totalWatchMinutes} min
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Vidéos consultées</p>
          <p className="text-2xl font-display font-semibold text-slate-900 tabular-nums">
            {summary.totalViews}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Taux de complétion</p>
          <p className="text-2xl font-display font-semibold text-slate-900 tabular-nums">
            {summary.completionRatePct}%
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Alertes & Modération</p>
          <p className="text-2xl font-display font-semibold text-slate-900 tabular-nums">
            {summary.moderationBlocksCount + summary.reportsCount}
          </p>
        </div>
      </div>

      {/* School Learning Progress Summary (Courses, Exams, Interactive Tests) */}
      {visibleChildProfiles.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Suivi scolaire Découvrir (Cours, Examens & Tests)
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              {DISCOVER_COURSES.length} cours · {DISCOVER_ASSESSMENTS.length} évaluations
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleChildProfiles.map((child) => {
              const prog = learningProgressByProfile[child.id];
              const completedCourses = prog?.completedCourseIds?.length || 0;
              const results = Object.entries(prog?.assessmentResults || {});
              return (
                <div
                  key={child.id}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {child.name}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        · {child.schoolLevel || 'CM1'}
                      </span>
                    </p>
                    <span className="text-xs font-medium text-blue-700 flex items-center gap-1 tabular-nums">
                      <BookOpen className="w-3.5 h-3.5" />
                      {completedCourses}/{DISCOVER_COURSES.length} cours terminés
                    </span>
                  </div>
                  {results.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aucun examen ou test interactif complété pour le moment.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {results.map(([assessmentId, summaryItem]) => {
                        const meta = DISCOVER_ASSESSMENTS.find((a) => a.id === assessmentId);
                        return (
                          <div
                            key={assessmentId}
                            className="flex items-center justify-between text-xs bg-white px-3 py-1.5 rounded-lg border border-slate-200"
                          >
                            <span className="text-slate-700 truncate pr-2">
                              {meta?.title || assessmentId}
                            </span>
                            <span
                              className={`font-mono font-semibold tabular-nums shrink-0 ${
                                summaryItem.passed ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {summaryItem.gradeOutOf20}/20 ({summaryItem.pct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Category Breakdown */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Répartition par thématique
          </h2>
          {summary.categoryBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aucune lecture enregistrée pour ce profil.
            </p>
          ) : (
            <div className="space-y-3">
              {summary.categoryBreakdown.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{item.category}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.minutes} min ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Detailed Event Table */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Journal chronologique ({filteredLogs.length})
          </h2>

          {filteredLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              Aucune activité enregistrée pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Heure</th>
                    <th className="py-2.5 pr-3 font-semibold">Profil</th>
                    <th className="py-2.5 pr-3 font-semibold">Action</th>
                    <th className="py-2.5 pr-3 font-semibold">Vidéo</th>
                    <th className="py-2.5 pr-3 font-semibold">Appareil</th>
                    <th className="py-2.5 font-semibold text-right">Durée</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLogs.slice(0, 30).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAtMs).toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 whitespace-nowrap">
                        {log.profileName}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            log.action === 'moderation' || log.action === 'report'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {ACTION_LABEL[log.action]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700 max-w-[240px] truncate">
                        {log.videoTitle}
                        {log.details ? ` (${log.details})` : ''}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                        {log.deviceName}
                      </td>
                      <td className="py-2.5 font-mono tabular-nums text-slate-700 text-right whitespace-nowrap">
                        {log.watchedSeconds > 0 ? `${log.watchedSeconds}s` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
