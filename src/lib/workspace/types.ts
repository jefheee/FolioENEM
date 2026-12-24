import type { AdmissionPathway, CutoffCourse } from "@/lib/admission/calculator";
import type { EssayThemeRow, ReferenceEssayRow, SavedEssayRow } from "@/components/essay/EssayStudio";
import type { FormulaItem } from "@/components/formulas/FormulasCatalog";
import type { InepOfficialInfoRow } from "@/components/guide/InepGuideWorkspace";
import type { HistoryRecordView } from "@/components/history/HistoryCharts";
import type { ErrorEntry, GlobalFlashcard, ReviewItem } from "@/components/review/ReviewWorkspace";
import type { ExamRow, SimulationSummary } from "@/components/simulation/SimuladosHub";
import type { StudyQuestion } from "@/components/study/StudyWorkspace";
import type { SelfAssessmentMap } from "@/lib/pedagogy/personalization";

export type WorkspaceSection = "home" | "practice" | "simulados" | "essay" | "account";
export type PracticeSubTab = "questions" | "review" | "formulas";
export type SimuladosSubTab = "custom" | "official" | "history";
export type AccountSubTab = "profile" | "history" | "admission" | "guide" | "preferences";

export type MainBottleneck = "base_teorica" | "tempo" | "interpretacao" | "redacao";

export interface QuotaProfile {
  escolaPublica?: boolean;
  baixaRenda?: boolean;
  ppi?: boolean;
  pcd?: boolean;
  scResident?: boolean;
}

export interface CourseWeights {
  lc: number;
  ch: number;
  cn: number;
  mt: number;
  essay: number;
  referenceCutoff?: number | null;
  institutionSample?: string | null;
}

export interface BookletStrokePoint {
  x: number; // 0..1 normalized to page width
  y: number; // 0..1 normalized to page height
}

export interface BookletStroke {
  id: string;
  tool: "pen" | "highlighter";
  color: string;
  width: number;
  points: BookletStrokePoint[];
}

export interface FlashcardDeckSummary {
  discipline: string;
  area: string;
  total_cards: number;
  topics_count: number;
}

export interface WritingProfile {
  essayCount: number;
  avgTotal: number;
  averages: { c1: number; c2: number; c3: number; c4: number; c5: number };
  strongest: { key: "c1" | "c2" | "c3" | "c4" | "c5"; label: string; score: number };
  weakest: { key: "c1" | "c2" | "c3" | "c4" | "c5"; label: string; score: number };
  keepDoing: string[];
  fixFirst: string[];
  repeatedConnectives: Array<{ term: string; count: number }>;
  personalizedTips: string[];
  updatedAt: string;
}

export interface WorkspaceProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  handle: string | null;
  target_course: string | null;
  target_uf: string;
  target_exam_year: number;
  preferred_language: "ingles" | "espanhol";
  theme_preference: "dark" | "paper";
  daily_goal_questions: number;
  weekly_study_hours: number;
  study_days_per_week: number;
  main_bottleneck: MainBottleneck | null;
  quota_profile_json: QuotaProfile | null;
  course_weights_json: CourseWeights | null;
  onboarding_completed: boolean;
  has_previous_enem: boolean | null;
  target_score_lc: number | null;
  target_score_ch: number | null;
  target_score_cn: number | null;
  target_score_mt: number | null;
  target_score_essay: number | null;
  self_assessment_json: SelfAssessmentMap | null;
  writing_profile_json: WritingProfile | null;
}

export interface WorkspaceUserAnswerSummary {
  question_id: string;
  is_correct: boolean;
  confidence_level: string;
  is_favorite: boolean;
  answered_at: string;
  area: "LC" | "CH" | "CN" | "MT";
  discipline: string;
  topic: string;
  incidence_weight: number;
}

export interface ActiveSimulationBanner {
  id: string;
  mode: string;
  remaining_seconds: number;
  started_at: string;
  exam_title: string | null;
  answered_count?: number;
  total_questions?: number;
}

export interface WorkspaceBootstrapData {
  user: {
    id: string;
    email: string | null;
    name: string;
    avatarUrl: string | null;
  };
  profile: WorkspaceProfile;
  aiEnabled: boolean;
  dashboard: {
    answers: WorkspaceUserAnswerSummary[];
    dueCount: number;
    gradedEssaysCount: number;
    activeSimulation: ActiveSimulationBanner | null;
    recentEssays: Array<{
      total_score: number | null;
      c1_score: number | null;
      c2_score: number | null;
      c3_score: number | null;
      c4_score: number | null;
      c5_score: number | null;
      evaluation_mode: string | null;
      created_at: string;
    }>;
  };
  practice: {
    initialQuestions: StudyQuestion[];
    availableTopics: string[];
    answeredIds: string[];
    wrongIds: string[];
    guessedIds: string[];
    favoriteIds: string[];
    cachedExplanationIds: string[];
    dueItems: ReviewItem[];
    errorEntries: ErrorEntry[];
    sampleFlashcards: GlobalFlashcard[];
    flashcardDecks: FlashcardDeckSummary[];
    queuedFlashcardIds: string[];
    formulas: FormulaItem[];
  };
  simulados: {
    exams: ExamRow[];
    history: SimulationSummary[];
  };
  essay: {
    themes: EssayThemeRow[];
    referenceEssays: ReferenceEssayRow[];
    savedEssays: SavedEssayRow[];
  };
  account: {
    examHistory: HistoryRecordView[];
    cutoffCourses: CutoffCourse[];
    admissionPathways: AdmissionPathway[];
    inepInfo: InepOfficialInfoRow[];
  };
}
