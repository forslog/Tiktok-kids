export type PlatformId =
  | 'lumiclip'
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'snapchat';

export type AgeBracket = '6-9' | '10-13' | '14-17';

export type SchoolLevel =
  | 'CP'
  | 'CE1'
  | 'CE2'
  | 'CM1'
  | 'CM2'
  | '6e'
  | '5e'
  | '4e'
  | '3e'
  | '2nde'
  | '1ere'
  | 'Terminale';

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

export type SupportedLanguage = 'fr' | 'en' | 'es' | 'ar';

export interface LocalizedVideoText {
  title: string;
  description: string;
}

export interface VideoItem {
  id: string;
  title: string;
  description?: string;
  translations?: Partial<Record<SupportedLanguage, LocalizedVideoText>>;
  creatorName: string;
  platform: PlatformId;
  sourceUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
  category: VideoCategory;
  ageBracket: AgeBracket;
  schoolLevels?: SchoolLevel[];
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
  childAge?: number;
  schoolLevel?: SchoolLevel;
  allowedCategories: VideoCategory[];
  dailyLimitMinutes: number;
  themeLimitsMinutes?: Partial<Record<VideoCategory, number>>;
  manualAppLocked?: boolean;
  limitResetAtMs?: number;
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

export type DiscoverSection = 'videos' | 'courses' | 'exams' | 'tests' | 'pdfs';

export type AssessmentQuestionType = 'qcm' | 'true_false' | 'fill_blank';

export interface CourseChapter {
  id: string;
  title: string;
  durationMin: number;
  summary: string;
  content: string[];
  keyTakeaways: string[];
  exampleBox?: {
    label: string;
    detail: string;
  };
}

export interface CourseResource {
  id: string;
  title: string;
  subject: string;
  description: string;
  category: VideoCategory;
  schoolLevels: SchoolLevel[];
  estimatedMinutes: number;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  instructor: string;
  linkedVideoId?: string;
  chapters: CourseChapter[];
}

export interface AssessmentQuestion {
  id: string;
  type: AssessmentQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  hint?: string;
  explanation: string;
  points: number;
}

export interface AssessmentResource {
  id: string;
  kind: 'exam' | 'test';
  title: string;
  subject: string;
  description: string;
  category: VideoCategory;
  schoolLevels: SchoolLevel[];
  durationMinutes: number;
  passingScorePct: number;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  questions: AssessmentQuestion[];
}

export interface PdfDocumentResource {
  id: string;
  title: string;
  docType: 'Cours PDF' | 'Sujet d’examen PDF' | 'Exercices corrigés PDF' | 'Mémo PDF';
  subject: string;
  description: string;
  category: VideoCategory;
  schoolLevels: SchoolLevel[];
  pageCountHint: number;
  sections: {
    heading: string;
    paragraphs?: string[];
    bullets?: string[];
  }[];
  linkedAssessmentId?: string;
  linkedCourseId?: string;
}

export interface AssessmentAttemptSummary {
  score: number;
  maxScore: number;
  pct: number;
  gradeOutOf20: number;
  passed: boolean;
  completedAtMs: number;
  attempts: number;
}

export interface ProfileLearningProgress {
  completedCourseIds: string[];
  assessmentResults: Record<string, AssessmentAttemptSummary>;
  openedPdfIds: string[];
}

