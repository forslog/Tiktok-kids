import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  GraduationCap,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  DISCOVER_ASSESSMENTS,
  DISCOVER_COURSES,
  DISCOVER_PDFS,
  gradeAssessment,
  isQuestionCorrect,
  matchesSchoolLevel,
} from '../data/learningResources';
import {
  AssessmentResource,
  ConnectedDevice,
  ContentNature,
  CourseResource,
  DiscoverSection,
  FamilyProfile,
  PdfDocumentResource,
  ProfileLearningProgress,
  SupportedLanguage,
  VideoCategory,
} from '../types';
import { getLocalizedVideoCopy } from '../utils/localization';
import {
  assessmentToPdfSpec,
  courseToPdfSpec,
  createPdfBlobUrl,
  PdfDocumentSpec,
  pdfResourceToSpec,
  triggerPdfDownload,
} from '../utils/pdfGenerator';
import { RankedVideo } from '../utils/recommendations';

const LEARNING_PROGRESS_KEY = 'kidtok_learning_progress_v1';

interface DiscoverLearningHubProps {
  activeProfile: FamilyProfile;
  discoverVideos: RankedVideo[];
  discoverQuery: string;
  onChangeDiscoverQuery: (q: string) => void;
  interestFilter: 'all' | Exclude<ContentNature, 'mixte'>;
  onChangeInterestFilter: (filter: 'all' | Exclude<ContentNature, 'mixte'>) => void;
  selectedCategory: 'all' | VideoCategory;
  onChangeSelectedCategory: (cat: 'all' | VideoCategory) => void;
  allCategories: VideoCategory[];
  displayLanguage: SupportedLanguage;
  resumeDevice?: ConnectedDevice;
  onJumpToVideo: (videoId: string, startSec?: number) => void;
  onRecordStudyActivity?: (entry: {
    resourceId: string;
    title: string;
    category: VideoCategory;
    durationSec: number;
    completed: boolean;
    details?: string;
  }) => void;
  onToggleHeaderSearchSlot?: React.ReactNode;
}

interface PdfViewerState {
  spec: PdfDocumentSpec;
  filename: string;
  blobUrl: string;
  resourceId: string;
}

const EMPTY_PROGRESS: ProfileLearningProgress = {
  completedCourseIds: [],
  assessmentResults: {},
  openedPdfIds: [],
};

function loadProgressMap(): Record<string, ProfileLearningProgress> {
  try {
    const raw = localStorage.getItem(LEARNING_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ProfileLearningProgress>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function toHandle(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `@${cleaned || 'kidtok'}`;
}

export const DiscoverLearningHub: React.FC<DiscoverLearningHubProps> = ({
  activeProfile,
  discoverVideos,
  discoverQuery,
  interestFilter,
  onChangeInterestFilter,
  selectedCategory,
  onChangeSelectedCategory,
  allCategories,
  displayLanguage,
  resumeDevice,
  onJumpToVideo,
  onRecordStudyActivity,
}) => {
  const [section, setSection] = useState<DiscoverSection>('courses');
  const [onlyMyLevel, setOnlyMyLevel] = useState<boolean>(false);
  const [progressByProfile, setProgressByProfile] = useState<
    Record<string, ProfileLearningProgress>
  >(() => loadProgressMap());

  // Modals state
  const [activeCourse, setActiveCourse] = useState<CourseResource | null>(null);
  const [chapterIndex, setChapterIndex] = useState<number>(0);

  const [activeAssessment, setActiveAssessment] = useState<AssessmentResource | null>(null);
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});
  const [showHint, setShowHint] = useState<boolean>(false);
  const [assessmentSubmitted, setAssessmentSubmitted] = useState<boolean>(false);
  const [timedOutAutoSubmit, setTimedOutAutoSubmit] = useState<boolean>(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  const [pdfViewer, setPdfViewer] = useState<PdfViewerState | null>(null);
  const [pdfRenderMode, setPdfRenderMode] = useState<'embed' | 'reader'>('reader');
  const printFrameRef = React.useRef<HTMLIFrameElement | null>(null);

  const profileProgress: ProfileLearningProgress =
    progressByProfile[activeProfile.id] || EMPTY_PROGRESS;

  useEffect(() => {
    try {
      localStorage.setItem(LEARNING_PROGRESS_KEY, JSON.stringify(progressByProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [progressByProfile]);

  useEffect(() => {
    return () => {
      if (pdfViewer?.blobUrl) {
        URL.revokeObjectURL(pdfViewer.blobUrl);
      }
    };
  }, [pdfViewer?.blobUrl]);

  // Countdown timer for active exam with automatic submission at 0:00
  useEffect(() => {
    if (
      !activeAssessment ||
      activeAssessment.kind !== 'exam' ||
      assessmentSubmitted
    ) {
      return;
    }
    if (remainingSeconds <= 0) {
      setTimedOutAutoSubmit(true);
      handleSubmitAssessment(activeAssessment);
      return;
    }
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeAssessment, assessmentSubmitted, remainingSeconds]);

  const queryLower = discoverQuery.trim().toLowerCase();

  const filteredCourses = useMemo(() => {
    return DISCOVER_COURSES.filter((c) => {
      if (selectedCategory !== 'all' && c.category !== selectedCategory) return false;
      if (onlyMyLevel && !matchesSchoolLevel(c.schoolLevels, activeProfile.schoolLevel)) {
        return false;
      }
      if (!queryLower) return true;
      return (
        c.title.toLowerCase().includes(queryLower) ||
        c.subject.toLowerCase().includes(queryLower) ||
        c.description.toLowerCase().includes(queryLower) ||
        c.schoolLevels.some((lv) => lv.toLowerCase().includes(queryLower))
      );
    });
  }, [selectedCategory, onlyMyLevel, activeProfile.schoolLevel, queryLower]);

  const filteredExams = useMemo(() => {
    return DISCOVER_ASSESSMENTS.filter((a) => {
      if (a.kind !== 'exam') return false;
      if (selectedCategory !== 'all' && a.category !== selectedCategory) return false;
      if (onlyMyLevel && !matchesSchoolLevel(a.schoolLevels, activeProfile.schoolLevel)) {
        return false;
      }
      if (!queryLower) return true;
      return (
        a.title.toLowerCase().includes(queryLower) ||
        a.subject.toLowerCase().includes(queryLower) ||
        a.description.toLowerCase().includes(queryLower) ||
        a.schoolLevels.some((lv) => lv.toLowerCase().includes(queryLower))
      );
    });
  }, [selectedCategory, onlyMyLevel, activeProfile.schoolLevel, queryLower]);

  const filteredTests = useMemo(() => {
    return DISCOVER_ASSESSMENTS.filter((a) => {
      if (a.kind !== 'test') return false;
      if (selectedCategory !== 'all' && a.category !== selectedCategory) return false;
      if (onlyMyLevel && !matchesSchoolLevel(a.schoolLevels, activeProfile.schoolLevel)) {
        return false;
      }
      if (!queryLower) return true;
      return (
        a.title.toLowerCase().includes(queryLower) ||
        a.subject.toLowerCase().includes(queryLower) ||
        a.description.toLowerCase().includes(queryLower) ||
        a.schoolLevels.some((lv) => lv.toLowerCase().includes(queryLower))
      );
    });
  }, [selectedCategory, onlyMyLevel, activeProfile.schoolLevel, queryLower]);

  // Combine dedicated PDFs + generated exam subjects/corrigés + course sheets
  const allPdfEntries = useMemo(() => {
    const entries: {
      id: string;
      title: string;
      docType: PdfDocumentResource['docType'];
      subject: string;
      description: string;
      category: VideoCategory;
      schoolLevels: CourseResource['schoolLevels'];
      spec: PdfDocumentSpec;
      filename: string;
    }[] = [];

    for (const doc of DISCOVER_PDFS) {
      entries.push({
        id: doc.id,
        title: doc.title,
        docType: doc.docType,
        subject: doc.subject,
        description: doc.description,
        category: doc.category,
        schoolLevels: doc.schoolLevels,
        spec: pdfResourceToSpec(doc),
        filename: `${doc.id}.pdf`,
      });
    }

    for (const exam of DISCOVER_ASSESSMENTS.filter((a) => a.kind === 'exam')) {
      entries.push({
        id: `pdf-sujet-${exam.id}`,
        title: `Sujet PDF : ${exam.title}`,
        docType: 'Sujet d’examen PDF',
        subject: exam.subject,
        description: `Énoncé imprimable (${exam.questions.length} questions, ${exam.durationMinutes} min).`,
        category: exam.category,
        schoolLevels: exam.schoolLevels,
        spec: assessmentToPdfSpec(exam, false),
        filename: `sujet-${exam.id}.pdf`,
      });
      entries.push({
        id: `pdf-corrige-${exam.id}`,
        title: `Corrigé PDF : ${exam.title}`,
        docType: 'Exercices corrigés PDF',
        subject: exam.subject,
        description: 'Réponses officielles, barème et explications détaillées.',
        category: exam.category,
        schoolLevels: exam.schoolLevels,
        spec: assessmentToPdfSpec(exam, true),
        filename: `corrige-${exam.id}.pdf`,
      });
    }

    return entries.filter((entry) => {
      if (selectedCategory !== 'all' && entry.category !== selectedCategory) return false;
      if (onlyMyLevel && !matchesSchoolLevel(entry.schoolLevels, activeProfile.schoolLevel)) {
        return false;
      }
      if (!queryLower) return true;
      return (
        entry.title.toLowerCase().includes(queryLower) ||
        entry.subject.toLowerCase().includes(queryLower) ||
        entry.description.toLowerCase().includes(queryLower) ||
        entry.docType.toLowerCase().includes(queryLower)
      );
    });
  }, [selectedCategory, onlyMyLevel, activeProfile.schoolLevel, queryLower]);

  const updateProfileProgress = (
    updater: (prev: ProfileLearningProgress) => ProfileLearningProgress,
  ) => {
    setProgressByProfile((prev) => {
      const current = prev[activeProfile.id] || EMPTY_PROGRESS;
      return {
        ...prev,
        [activeProfile.id]: updater(current),
      };
    });
  };

  const handleOpenCourse = (course: CourseResource) => {
    setActiveCourse(course);
    setChapterIndex(0);
  };

  const handleToggleCourseComplete = (course: CourseResource) => {
    const alreadyDone = profileProgress.completedCourseIds.includes(course.id);
    updateProfileProgress((prev) => {
      const exists = prev.completedCourseIds.includes(course.id);
      return {
        ...prev,
        completedCourseIds: exists
          ? prev.completedCourseIds.filter((id) => id !== course.id)
          : [...prev.completedCourseIds, course.id],
      };
    });
    if (!alreadyDone && onRecordStudyActivity) {
      onRecordStudyActivity({
        resourceId: course.id,
        title: `Cours : ${course.title}`,
        category: course.category,
        durationSec: course.estimatedMinutes * 60,
        completed: true,
        details: `Cours terminé (${course.subject})`,
      });
    }
  };

  const handleStartAssessment = (assessment: AssessmentResource) => {
    setActiveAssessment(assessment);
    setQuestionIndex(0);
    setAnswers({});
    setCheckedQuestions({});
    setShowHint(false);
    setAssessmentSubmitted(false);
    setTimedOutAutoSubmit(false);
    setRemainingSeconds(assessment.durationMinutes * 60);
  };

  const handleSubmitAssessment = (assessment: AssessmentResource) => {
    const result = gradeAssessment(assessment, answers);
    setAssessmentSubmitted(true);
    updateProfileProgress((prev) => {
      const existing = prev.assessmentResults[assessment.id];
      return {
        ...prev,
        assessmentResults: {
          ...prev.assessmentResults,
          [assessment.id]: {
            score: result.score,
            maxScore: result.maxScore,
            pct: result.pct,
            gradeOutOf20: result.gradeOutOf20,
            passed: result.passed,
            completedAtMs: Date.now(),
            attempts: (existing?.attempts || 0) + 1,
          },
        },
      };
    });
    if (onRecordStudyActivity) {
      const prefix = assessment.kind === 'exam' ? 'Examen' : 'Test';
      const usedSeconds =
        assessment.kind === 'exam'
          ? Math.max(30, assessment.durationMinutes * 60 - remainingSeconds)
          : assessment.durationMinutes * 60;
      onRecordStudyActivity({
        resourceId: assessment.id,
        title: `${prefix} : ${assessment.title}`,
        category: assessment.category,
        durationSec: usedSeconds,
        completed: result.passed,
        details: `${result.gradeOutOf20}/20 (${result.pct}%)`,
      });
    }
  };

  const handleOpenPdfViewer = (
    resourceId: string,
    spec: PdfDocumentSpec,
    filename: string,
  ) => {
    if (pdfViewer?.blobUrl) {
      URL.revokeObjectURL(pdfViewer.blobUrl);
    }
    const blobUrl = createPdfBlobUrl(spec);
    setPdfRenderMode('reader');
    setPdfViewer({ spec, filename, blobUrl, resourceId });
    updateProfileProgress((prev) => ({
      ...prev,
      openedPdfIds: prev.openedPdfIds.includes(resourceId)
        ? prev.openedPdfIds
        : [...prev.openedPdfIds, resourceId],
    }));
  };

  const statsSummary = useMemo(() => {
    const completedCourses = profileProgress.completedCourseIds.length;
    const results = Object.values(profileProgress.assessmentResults);
    const passedCount = results.filter((r) => r.passed).length;
    const bestGrade = results.reduce((max, r) => Math.max(max, r.gradeOutOf20), 0);
    return {
      completedCourses,
      passedCount,
      bestGrade,
      pdfsOpened: profileProgress.openedPdfIds.length,
    };
  }, [profileProgress]);

  const currentQuestion =
    activeAssessment && activeAssessment.questions[questionIndex]
      ? activeAssessment.questions[questionIndex]
      : null;

  const assessmentResult =
    activeAssessment && assessmentSubmitted
      ? gradeAssessment(activeAssessment, answers)
      : null;

  const currentChapter =
    activeCourse && activeCourse.chapters[chapterIndex]
      ? activeCourse.chapters[chapterIndex]
      : null;

  return (
    <div className="space-y-5">
      {/* Learning Progress Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-zinc-900/90 border border-white/10">
          <p className="text-[11px] text-zinc-400">Cours terminés</p>
          <p className="text-lg font-display font-bold text-white tabular-nums">
            {statsSummary.completedCourses}/{DISCOVER_COURSES.length}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-900/90 border border-white/10">
          <p className="text-[11px] text-zinc-400">Tests & Examens réussis</p>
          <p className="text-lg font-display font-bold text-[#25F4EE] tabular-nums">
            {statsSummary.passedCount}/{DISCOVER_ASSESSMENTS.length}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-900/90 border border-white/10">
          <p className="text-[11px] text-zinc-400">Meilleure note</p>
          <p className="text-lg font-display font-bold text-amber-300 tabular-nums">
            {statsSummary.bestGrade > 0 ? `${statsSummary.bestGrade}/20` : '—'}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-900/90 border border-white/10">
          <p className="text-[11px] text-zinc-400">Fiches PDF consultées</p>
          <p className="text-lg font-display font-bold text-[#FE2C55] tabular-nums">
            {statsSummary.pdfsOpened}
          </p>
        </div>
      </div>

      {/* Main Discover Section Navigation Tabs */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Sections de Découvrir"
      >
        {(
          [
            {
              id: 'courses',
              label: 'Cours',
              count: filteredCourses.length,
              icon: BookOpen,
            },
            {
              id: 'exams',
              label: 'Examens',
              count: filteredExams.length,
              icon: GraduationCap,
            },
            {
              id: 'tests',
              label: 'Tests interactifs',
              count: filteredTests.length,
              icon: Sparkles,
            },
            {
              id: 'pdfs',
              label: 'Fiches PDF',
              count: allPdfEntries.length,
              icon: FileText,
            },
            {
              id: 'videos',
              label: 'Vidéos',
              count: discoverVideos.length,
              icon: Video,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[#FE2C55] text-white border-[#FE2C55]'
                  : 'bg-zinc-900 text-zinc-300 border-white/10 hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                  active ? 'bg-black/25 text-white' : 'bg-white/10 text-zinc-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Category + School Level Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {activeProfile.schoolLevel && (
          <button
            type="button"
            onClick={() => setOnlyMyLevel((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
              onlyMyLevel
                ? 'bg-[#25F4EE] text-black border-[#25F4EE]'
                : 'bg-zinc-900 text-[#25F4EE] border-[#25F4EE]/30 hover:bg-zinc-800'
            }`}
          >
            Mon niveau : {activeProfile.schoolLevel}
          </button>
        )}

        {section === 'videos' &&
          (
            [
              { id: 'all', label: 'Tout' },
              { id: 'educatif', label: 'Éducatif' },
              { id: 'divertissant', label: 'Loisirs' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeInterestFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                interestFilter === opt.id
                  ? 'bg-[#FE2C55] text-white'
                  : 'bg-zinc-900 text-zinc-300 border border-white/10'
              }`}
            >
              {opt.label}
            </button>
          ))}

        <button
          type="button"
          onClick={() => onChangeSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
            selectedCategory === 'all'
              ? 'bg-white text-black'
              : 'bg-zinc-900 text-zinc-300 border border-white/10'
          }`}
        >
          Toutes catégories
        </button>
        {allCategories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onChangeSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              selectedCategory === cat
                ? 'bg-white text-black'
                : 'bg-zinc-900 text-zinc-300 border border-white/10'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* SECTION: COURS */}
      {section === 'courses' && (
        <div className="space-y-4">
          {filteredCourses.length === 0 ? (
            <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">
                Aucun cours ne correspond à ce filtre.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOnlyMyLevel(false);
                  onChangeSelectedCategory('all');
                }}
                className="px-4 py-2 rounded-lg bg-[#FE2C55] text-white text-xs font-semibold"
              >
                Afficher tous les cours
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCourses.map((course) => {
                const completed = profileProgress.completedCourseIds.includes(course.id);
                const levelMatch = matchesSchoolLevel(
                  course.schoolLevels,
                  activeProfile.schoolLevel,
                );
                return (
                  <article
                    key={course.id}
                    className="kidtok-scroll-item p-4 rounded-2xl bg-zinc-900 border border-white/10 flex flex-col justify-between gap-4 hover:border-white/25 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#25F4EE]">
                          {course.subject}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {levelMatch && activeProfile.schoolLevel && (
                            <span className="px-2 py-0.5 rounded bg-[#25F4EE]/15 text-[#25F4EE] text-[10px] font-semibold">
                              Programme {activeProfile.schoolLevel}
                            </span>
                          )}
                          {completed && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Terminé
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="text-base font-display font-bold text-white leading-snug">
                        {course.title}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {course.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 pt-1">
                        <span className="flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-zinc-400" />
                          {course.chapters.length} chapitres
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-zinc-400" />
                          {course.estimatedMinutes} min
                        </span>
                        <span>Niveaux : {course.schoolLevels.join(', ')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => handleOpenCourse(course)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#FE2C55] hover:bg-[#e5234a] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Lire le cours</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPdfViewer(
                            `course-pdf-${course.id}`,
                            courseToPdfSpec(course),
                            `${course.id}.pdf`,
                          )
                        }
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#25F4EE]" />
                        <span>PDF</span>
                      </button>
                      {course.linkedVideoId && (
                        <button
                          type="button"
                          onClick={() => onJumpToVideo(course.linkedVideoId!, 0)}
                          aria-label="Voir la vidéo associée"
                          className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Vidéo</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: EXAMENS */}
      {section === 'exams' && (
        <div className="space-y-4">
          {filteredExams.length === 0 ? (
            <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">
                Aucun examen pour ce filtre.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOnlyMyLevel(false);
                  onChangeSelectedCategory('all');
                }}
                className="px-4 py-2 rounded-lg bg-[#FE2C55] text-white text-xs font-semibold"
              >
                Voir tous les examens
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredExams.map((exam) => {
                const attempt = profileProgress.assessmentResults[exam.id];
                const levelMatch = matchesSchoolLevel(
                  exam.schoolLevels,
                  activeProfile.schoolLevel,
                );
                return (
                  <article
                    key={exam.id}
                    className="kidtok-scroll-item p-4 rounded-2xl bg-zinc-900 border border-white/10 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1">
                          <GraduationCap className="w-3.5 h-3.5" />
                          {exam.subject}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {levelMatch && activeProfile.schoolLevel && (
                            <span className="px-2 py-0.5 rounded bg-[#25F4EE]/15 text-[#25F4EE] text-[10px] font-semibold">
                              Niveau {activeProfile.schoolLevel}
                            </span>
                          )}
                          {attempt && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                                attempt.passed
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              Note : {attempt.gradeOutOf20}/20
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="text-base font-display font-bold text-white leading-snug">
                        {exam.title}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {exam.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                        <span className="flex items-center gap-1">
                          <Timer className="w-3.5 h-3.5" />
                          {exam.durationMinutes} min chronométrées
                        </span>
                        <span>{exam.questions.length} questions</span>
                        <span>Niveaux : {exam.schoolLevels.join(', ')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => handleStartAssessment(exam)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#FE2C55] hover:bg-[#e5234a] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{attempt ? 'Repasser l’examen' : 'Passer l’examen'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPdfViewer(
                            `pdf-sujet-${exam.id}`,
                            assessmentToPdfSpec(exam, false),
                            `sujet-${exam.id}.pdf`,
                          )
                        }
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#25F4EE]" />
                        <span>Sujet PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPdfViewer(
                            `pdf-corrige-${exam.id}`,
                            assessmentToPdfSpec(exam, true),
                            `corrige-${exam.id}.pdf`,
                          )
                        }
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Corrigé PDF</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: TESTS INTERACTIFS */}
      {section === 'tests' && (
        <div className="space-y-4">
          {filteredTests.length === 0 ? (
            <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">
                Aucun test interactif pour ce filtre.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOnlyMyLevel(false);
                  onChangeSelectedCategory('all');
                }}
                className="px-4 py-2 rounded-lg bg-[#FE2C55] text-white text-xs font-semibold"
              >
                Voir tous les tests
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTests.map((testItem) => {
                const attempt = profileProgress.assessmentResults[testItem.id];
                return (
                  <article
                    key={testItem.id}
                    className="kidtok-scroll-item p-4 rounded-2xl bg-zinc-900 border border-white/10 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#25F4EE] flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          {testItem.subject}
                        </span>
                        {attempt && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                              attempt.passed
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            Score : {attempt.pct}% ({attempt.attempts} essai{attempt.attempts > 1 ? 's' : ''})
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-display font-bold text-white leading-snug">
                        {testItem.title}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {testItem.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                        <span>{testItem.questions.length} défis interactifs</span>
                        <span>Indices & correction en direct</span>
                        <span>Niveaux : {testItem.schoolLevels.join(', ')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => handleStartAssessment(testItem)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#25F4EE] hover:bg-[#1ad9d3] text-black text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{attempt ? 'Rejouer le test' : 'Démarrer le test'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPdfViewer(
                            `pdf-test-${testItem.id}`,
                            assessmentToPdfSpec(testItem, true),
                            `${testItem.id}.pdf`,
                          )
                        }
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#FE2C55]" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: FICHES PDF */}
      {section === 'pdfs' && (
        <div className="space-y-4">
          {allPdfEntries.length === 0 ? (
            <div className="p-8 rounded-2xl bg-zinc-900 border border-white/10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">
                Aucune fiche PDF trouvée.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOnlyMyLevel(false);
                  onChangeSelectedCategory('all');
                }}
                className="px-4 py-2 rounded-lg bg-[#FE2C55] text-white text-xs font-semibold"
              >
                Afficher toutes les fiches PDF
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {allPdfEntries.map((entry) => {
                const opened = profileProgress.openedPdfIds.includes(entry.id);
                return (
                  <article
                    key={entry.id}
                    className="kidtok-scroll-item p-4 rounded-2xl bg-zinc-900 border border-white/10 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px] font-semibold">
                          {entry.docType}
                        </span>
                        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                          {opened && (
                            <span className="text-emerald-400 font-medium">Consulté</span>
                          )}
                          <span>{entry.schoolLevels.join(', ')}</span>
                        </div>
                      </div>
                      <h3 className="text-sm font-display font-bold text-white leading-snug">
                        {entry.title}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {entry.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPdfViewer(entry.id, entry.spec, entry.filename)
                        }
                        className="flex-1 py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#25F4EE]" />
                        <span>Lire le PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerPdfDownload(entry.spec, entry.filename);
                          updateProfileProgress((prev) => ({
                            ...prev,
                            openedPdfIds: prev.openedPdfIds.includes(entry.id)
                              ? prev.openedPdfIds
                              : [...prev.openedPdfIds, entry.id],
                          }));
                        }}
                        className="py-2 px-3 rounded-xl bg-[#FE2C55] hover:bg-[#e5234a] text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Télécharger</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: VIDEOS */}
      {section === 'videos' && (
        <div className="space-y-4">
          {resumeDevice && (
            <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#25F4EE]">
                  Reprise multi-appareils · {resumeDevice.deviceName}
                </p>
                <p className="text-sm font-medium text-white">
                  {resumeDevice.lastVideoTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onJumpToVideo(resumeDevice.lastVideoId, resumeDevice.lastPositionSec)
                }
                className="px-4 py-2 rounded-lg bg-white text-black text-xs font-semibold whitespace-nowrap"
              >
                Reprendre (0:{String(resumeDevice.lastPositionSec).padStart(2, '0')})
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {discoverVideos.map(({ video }) => {
              const copy = getLocalizedVideoCopy(video, displayLanguage);
              return (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => onJumpToVideo(video.id, 0)}
                  className="kidtok-scroll-item kidtok-scroll-item--video group relative aspect-[9/16] rounded-xl overflow-hidden bg-zinc-900 border border-white/10 text-left"
                >
                  {video.thumbnailUrl && (
                    <img
                      src={video.thumbnailUrl}
                      alt={copy.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <div
                    className="absolute bottom-2.5 inset-x-2.5 space-y-1"
                    dir={displayLanguage === 'ar' ? 'rtl' : 'ltr'}
                  >
                    <p className="text-xs font-semibold text-white line-clamp-2">
                      {copy.title}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-zinc-300">
                      <span>{toHandle(video.creatorName)}</span>
                      <span className="tabular-nums flex items-center gap-0.5">
                        <Play className="w-2.5 h-2.5 fill-white" />
                        {video.viewsCount}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL: COURSE READER */}
      {activeCourse && currentChapter && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={activeCourse.title}
        >
          <div className="w-full max-w-3xl max-h-[90vh] bg-zinc-950 border border-white/15 rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-[#25F4EE]">
                  {activeCourse.subject} · {activeCourse.schoolLevels.join(', ')}
                </p>
                <h2 className="text-lg font-display font-bold text-white truncate">
                  {activeCourse.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleOpenPdfViewer(
                      `course-pdf-${activeCourse.id}`,
                      courseToPdfSpec(activeCourse),
                      `${activeCourse.id}.pdf`,
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-[#25F4EE]" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCourse(null)}
                  aria-label="Fermer le cours"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Chapter Tabs */}
            <div className="px-5 py-2.5 border-b border-white/10 flex items-center gap-2 overflow-x-auto bg-zinc-900/60">
              {activeCourse.chapters.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setChapterIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    idx === chapterIndex
                      ? 'bg-[#FE2C55] text-white'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/10'
                  }`}
                >
                  {idx + 1}. {ch.title}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-xs text-zinc-400">
                  Chapitre {chapterIndex + 1} sur {activeCourse.chapters.length} ·{' '}
                  {currentChapter.durationMin} min
                </p>
                <h3 className="text-xl font-display font-bold text-white">
                  {currentChapter.title}
                </h3>
                <p className="text-xs text-zinc-300 italic">{currentChapter.summary}</p>
              </div>

              <div className="space-y-3 text-sm text-zinc-200 leading-relaxed">
                {currentChapter.content.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>

              {currentChapter.exampleBox && (
                <div className="p-4 rounded-2xl bg-cyan-950/35 border border-[#25F4EE]/30 space-y-1">
                  <p className="text-xs font-bold text-[#25F4EE]">
                    {currentChapter.exampleBox.label}
                  </p>
                  <p className="text-sm text-white font-medium">
                    {currentChapter.exampleBox.detail}
                  </p>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 space-y-2">
                <p className="text-xs font-bold text-amber-300">À retenir</p>
                <ul className="space-y-1.5 text-xs text-zinc-200 list-disc pl-4">
                  {currentChapter.keyTakeaways.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-white/10 bg-zinc-900/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={chapterIndex === 0}
                  onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
                  className="px-3 py-2 rounded-xl bg-zinc-800 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Précédent</span>
                </button>
                <button
                  type="button"
                  disabled={chapterIndex >= activeCourse.chapters.length - 1}
                  onClick={() =>
                    setChapterIndex((i) =>
                      Math.min(activeCourse.chapters.length - 1, i + 1),
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-zinc-800 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1"
                >
                  <span>Suivant</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {activeCourse.linkedVideoId && (
                  <button
                    type="button"
                    onClick={() => {
                      const vidId = activeCourse.linkedVideoId!;
                      setActiveCourse(null);
                      onJumpToVideo(vidId, 0);
                    }}
                    className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 text-[#25F4EE]" />
                    <span>Voir la vidéo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleCourseComplete(activeCourse)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    profileProgress.completedCourseIds.includes(activeCourse.id)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#FE2C55] hover:bg-[#e5234a] text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {profileProgress.completedCourseIds.includes(activeCourse.id)
                      ? 'Cours terminé'
                      : 'Marquer terminé'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INTERACTIVE TEST OR TIMED EXAM */}
      {activeAssessment && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={activeAssessment.title}
        >
          <div className="w-full max-w-2xl max-h-[92vh] bg-zinc-950 border border-white/15 rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#25F4EE]">
                  {activeAssessment.kind === 'exam' ? 'Examen chronométré' : 'Test interactif'} ·{' '}
                  {activeAssessment.subject}
                </p>
                <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
                  {activeAssessment.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeAssessment.kind === 'exam' && !assessmentSubmitted && (
                  <span
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold tabular-nums flex items-center gap-1 ${
                      remainingSeconds <= 60
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-zinc-900 text-zinc-200 border border-white/10'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    {Math.floor(remainingSeconds / 60)}:
                    {String(remainingSeconds % 60).padStart(2, '0')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setActiveAssessment(null)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {!assessmentSubmitted && currentQuestion ? (
              <>
                {/* Question Stepper Pills */}
                <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between gap-3 bg-zinc-900/40">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeAssessment.questions.map((q, idx) => {
                      const answered = Boolean((answers[q.id] || '').trim());
                      const active = idx === questionIndex;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            setQuestionIndex(idx);
                            setShowHint(false);
                          }}
                          className={`w-7 h-7 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                            active
                              ? 'bg-[#FE2C55] text-white'
                              : answered
                              ? 'bg-[#25F4EE]/20 text-[#25F4EE] border border-[#25F4EE]/40'
                              : 'bg-zinc-900 text-zinc-400 border border-white/10'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
                    {currentQuestion.points} pts
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                  <div className="space-y-2">
                    <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                      Question {questionIndex + 1} / {activeAssessment.questions.length}
                    </span>
                    <h3 className="text-base sm:text-lg font-display font-bold text-white leading-snug">
                      {currentQuestion.prompt}
                    </h3>
                  </div>

                  {/* Answer Controls */}
                  {currentQuestion.type === 'fill_blank' ? (
                    <div className="space-y-2">
                      <label className="block text-xs text-zinc-400">
                        Ta réponse :
                      </label>
                      <input
                        type="text"
                        value={answers[currentQuestion.id] || ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: e.target.value,
                          }))
                        }
                        placeholder="Écris ta réponse ici..."
                        className="w-full px-4 py-3 rounded-xl bg-zinc-900 border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#25F4EE]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {(currentQuestion.options || ['Vrai', 'Faux']).map((option) => {
                        const selected = answers[currentQuestion.id] === option;
                        const isChecked =
                          activeAssessment.kind === 'test' &&
                          checkedQuestions[currentQuestion.id];
                        const isCorrectOpt =
                          option.toLowerCase() ===
                          currentQuestion.correctAnswer.toLowerCase();

                        let styleClass =
                          'bg-zinc-900 border-white/10 text-zinc-100 hover:border-white/30';
                        if (isChecked) {
                          if (isCorrectOpt) {
                            styleClass =
                              'bg-emerald-950/60 border-emerald-500 text-emerald-200';
                          } else if (selected) {
                            styleClass = 'bg-rose-950/60 border-rose-500 text-rose-200';
                          }
                        } else if (selected) {
                          styleClass = 'bg-[#FE2C55]/20 border-[#FE2C55] text-white';
                        }

                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                [currentQuestion.id]: option,
                              }))
                            }
                            className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-colors flex items-center justify-between gap-2 ${styleClass}`}
                          >
                            <span>{option}</span>
                            {selected && !isChecked && (
                              <span className="w-2.5 h-2.5 rounded-full bg-[#FE2C55]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Hint & Instant Check for Interactive Test mode */}
                  {activeAssessment.kind === 'test' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {currentQuestion.hint && (
                          <button
                            type="button"
                            onClick={() => setShowHint((h) => !h)}
                            className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-xs text-amber-300 flex items-center gap-1.5"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>{showHint ? 'Masquer l’indice' : 'Voir un indice'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!(answers[currentQuestion.id] || '').trim()}
                          onClick={() =>
                            setCheckedQuestions((prev) => ({
                              ...prev,
                              [currentQuestion.id]: true,
                            }))
                          }
                          className="px-3.5 py-1.5 rounded-lg bg-[#25F4EE] disabled:opacity-40 text-black text-xs font-bold"
                        >
                          Vérifier la réponse
                        </button>
                      </div>

                      {showHint && currentQuestion.hint && (
                        <p className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200">
                          Indice : {currentQuestion.hint}
                        </p>
                      )}

                      {checkedQuestions[currentQuestion.id] && (
                        <div
                          className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                            isQuestionCorrect(
                              currentQuestion,
                              answers[currentQuestion.id] || '',
                            )
                              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                          }`}
                        >
                          <p className="font-bold">
                            {isQuestionCorrect(
                              currentQuestion,
                              answers[currentQuestion.id] || '',
                            )
                              ? 'Bravo ! Bonne réponse.'
                              : `Réponse attendue : ${currentQuestion.correctAnswer}`}
                          </p>
                          <p className="text-zinc-200">{currentQuestion.explanation}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-white/10 bg-zinc-900/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={questionIndex === 0}
                    onClick={() => {
                      setQuestionIndex((i) => Math.max(0, i - 1));
                      setShowHint(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-zinc-800 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Précédent</span>
                  </button>

                  {questionIndex < activeAssessment.questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setQuestionIndex((i) => i + 1);
                        setShowHint(false);
                      }}
                      className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold flex items-center gap-1"
                    >
                      <span>Question suivante</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSubmitAssessment(activeAssessment)}
                      className="px-4 py-2 rounded-xl bg-[#FE2C55] hover:bg-[#e5234a] text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {activeAssessment.kind === 'exam'
                          ? 'Rendre la copie'
                          : 'Terminer le test'}
                      </span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              assessmentResult && (
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                  <div
                    className={`p-5 rounded-2xl border text-center space-y-2 ${
                      assessmentResult.passed
                        ? 'bg-emerald-950/35 border-emerald-500/40'
                        : 'bg-amber-950/35 border-amber-500/40'
                    }`}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      {timedOutAutoSubmit
                        ? 'Temps écoulé — copie rendue automatiquement'
                        : assessmentResult.passed
                        ? 'Félicitations !'
                        : 'Continue tes efforts !'}
                    </p>
                    <p className="text-3xl font-display font-bold text-white tabular-nums">
                      {assessmentResult.gradeOutOf20}/20{' '}
                      <span className="text-base font-normal text-zinc-300">
                        ({assessmentResult.pct}%)
                      </span>
                    </p>
                    <p className="text-xs text-zinc-300">
                      {assessmentResult.correctCount} bonne(s) réponse(s) sur{' '}
                      {activeAssessment.questions.length} · Score : {assessmentResult.score}/
                      {assessmentResult.maxScore} pts
                    </p>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-white">
                      Correction détaillée
                    </h3>
                    {activeAssessment.questions.map((q, idx) => {
                      const given = answers[q.id] || '';
                      const ok = isQuestionCorrect(q, given);
                      return (
                        <div
                          key={q.id}
                          className="p-3.5 rounded-xl bg-zinc-900 border border-white/10 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-white">
                              {idx + 1}. {q.prompt}
                            </p>
                            {ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Ta réponse :{' '}
                            <span className={ok ? 'text-emerald-300' : 'text-rose-300'}>
                              {given || 'Aucune réponse'}
                            </span>{' '}
                            · Attendu :{' '}
                            <span className="text-white font-medium">{q.correctAnswer}</span>
                          </p>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">
                            {q.explanation}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenPdfViewer(
                          `pdf-corrige-${activeAssessment.id}`,
                          assessmentToPdfSpec(activeAssessment, true),
                          `corrige-${activeAssessment.id}.pdf`,
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-[#25F4EE]" />
                      <span>Corrigé en PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartAssessment(activeAssessment)}
                      className="px-4 py-2 rounded-xl bg-[#FE2C55] hover:bg-[#e5234a] text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Recommencer</span>
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* MODAL: IN-APP PDF READER & DOWNLOADER */}
      {pdfViewer && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={pdfViewer.spec.title}
        >
          <div className="w-full max-w-4xl h-[90vh] bg-zinc-950 border border-white/15 rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#25F4EE]">
                  {pdfViewer.spec.badge}
                </p>
                <h2 className="text-base font-display font-bold text-white truncate">
                  {pdfViewer.spec.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex p-0.5 rounded-lg bg-zinc-900 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPdfRenderMode('reader')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      pdfRenderMode === 'reader'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Vue Fiche
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfRenderMode('embed')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      pdfRenderMode === 'embed'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Aperçu PDF natif
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (pdfRenderMode === 'embed' && printFrameRef.current?.contentWindow) {
                      try {
                        printFrameRef.current.contentWindow.print();
                        return;
                      } catch {
                        // Fallback to download if sandbox restricts print
                      }
                    }
                    triggerPdfDownload(pdfViewer.spec, pdfViewer.filename);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold"
                >
                  Imprimer
                </button>
                <button
                  type="button"
                  onClick={() => triggerPdfDownload(pdfViewer.spec, pdfViewer.filename)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#FE2C55] hover:bg-[#e5234a] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger .pdf</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfViewer(null)}
                  aria-label="Fermer l’aperçu PDF"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {pdfRenderMode === 'embed' ? (
              <div className="flex-1 bg-zinc-900 flex flex-col">
                <iframe
                  ref={printFrameRef}
                  src={pdfViewer.blobUrl}
                  title={pdfViewer.spec.title}
                  className="w-full flex-1 border-0 bg-white"
                />
                <div className="px-4 py-2 bg-zinc-950 border-t border-white/10 text-[11px] text-zinc-400 flex items-center justify-between">
                  <span>
                    Si votre navigateur bloque l’aperçu PDF intégré, utilisez « Vue Fiche » ou « Télécharger .pdf ».
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-zinc-900/70">
                <div className="max-w-2xl mx-auto bg-white text-slate-900 rounded-2xl shadow-xl overflow-hidden">
                  <div className="bg-slate-900 text-white px-6 py-4 border-b-4 border-[#FE2C55] flex items-center justify-between gap-3">
                    <span className="font-display font-bold text-sm">
                      KidTok Découvrir · Document PDF
                    </span>
                    <span className="text-xs font-semibold text-[#25F4EE]">
                      {pdfViewer.spec.badge}
                    </span>
                  </div>
                  <div className="p-6 sm:p-8 space-y-6">
                    <div className="space-y-1.5 border-b border-slate-200 pb-4">
                      <h3 className="text-xl font-display font-bold text-slate-900">
                        {pdfViewer.spec.title}
                      </h3>
                      <p className="text-xs text-slate-600">{pdfViewer.spec.subtitle}</p>
                      <p className="text-[11px] font-semibold text-[#FE2C55] pt-1">
                        {pdfViewer.spec.metadataLine}
                      </p>
                    </div>

                    <div className="space-y-5">
                      {pdfViewer.spec.sections.map((sec, idx) => (
                        <section key={idx} className="space-y-2">
                          <h4 className="text-sm font-display font-bold text-slate-900">
                            {sec.heading}
                          </h4>
                          {sec.paragraphs?.map((p, pIdx) => (
                            <p key={pIdx} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                              {p}
                            </p>
                          ))}
                          {sec.bullets && sec.bullets.length > 0 && (
                            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700">
                              {sec.bullets.map((b, bIdx) => (
                                <li key={bIdx}>{b}</li>
                              ))}
                            </ul>
                          )}
                        </section>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
