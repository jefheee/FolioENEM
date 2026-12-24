import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isAiEnabled } from "@/lib/ai/gemini";
import type { AdmissionPathway, CutoffCourse } from "@/lib/admission/calculator";
import type { EssayThemeRow, ReferenceEssayRow, SavedEssayRow } from "@/components/essay/EssayStudio";
import type { FormulaItem } from "@/components/formulas/FormulasCatalog";
import type { InepOfficialInfoRow } from "@/components/guide/InepGuideWorkspace";
import type { HistoryRecordView } from "@/components/history/HistoryCharts";
import type { ErrorEntry, GlobalFlashcard, ReviewItem } from "@/components/review/ReviewWorkspace";
import type { ExamRow, SimulationSummary } from "@/components/simulation/SimuladosHub";
import type { StudyQuestion } from "@/components/study/StudyWorkspace";
import type {
  CourseWeights,
  FlashcardDeckSummary,
  MainBottleneck,
  QuotaProfile,
  WorkspaceBootstrapData,
  WorkspaceProfile,
  WorkspaceUserAnswerSummary,
  WritingProfile,
} from "@/lib/workspace/types";

export async function getWorkspaceBootstrapData(
  supabase: SupabaseClient,
  user: User,
  rawProfile: Record<string, unknown> | null,
): Promise<WorkspaceBootstrapData> {
  const aiEnabled = isAiEnabled();
  const nowIso = new Date().toISOString();

  const preferredLang: "ingles" | "espanhol" =
    rawProfile?.preferred_language === "espanhol" ? "espanhol" : "ingles";

  const userName =
    (rawProfile?.full_name as string | undefined) ??
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email ??
    "Estudante";

  const userAvatar =
    (rawProfile?.avatar_url as string | undefined) ??
    (user.user_metadata?.avatar_url as string | undefined) ??
    (user.user_metadata?.picture as string | undefined) ??
    null;

  const profile: WorkspaceProfile = {
    id: user.id,
    full_name: userName,
    avatar_url: userAvatar,
    handle: (rawProfile?.handle as string | null) ?? null,
    target_course: (rawProfile?.target_course as string | null) ?? null,
    target_uf: (rawProfile?.target_uf as string | undefined) ?? "SC",
    target_exam_year: Number(rawProfile?.target_exam_year ?? 2027),
    preferred_language: preferredLang,
    theme_preference: rawProfile?.theme_preference === "paper" ? "paper" : "dark",
    daily_goal_questions: Number(rawProfile?.daily_goal_questions ?? 20),
    weekly_study_hours: Number(rawProfile?.weekly_study_hours ?? 10),
    study_days_per_week: Number(rawProfile?.study_days_per_week ?? 5),
    main_bottleneck: (rawProfile?.main_bottleneck as MainBottleneck | null) ?? null,
    quota_profile_json: (rawProfile?.quota_profile_json as QuotaProfile | null) ?? null,
    course_weights_json: (rawProfile?.course_weights_json as CourseWeights | null) ?? null,
    onboarding_completed: Boolean(rawProfile?.onboarding_completed),
    has_previous_enem:
      rawProfile?.has_previous_enem === null || rawProfile?.has_previous_enem === undefined
        ? null
        : Boolean(rawProfile.has_previous_enem),
    target_score_lc:
      rawProfile?.target_score_lc != null ? Number(rawProfile.target_score_lc) : null,
    target_score_ch:
      rawProfile?.target_score_ch != null ? Number(rawProfile.target_score_ch) : null,
    target_score_cn:
      rawProfile?.target_score_cn != null ? Number(rawProfile.target_score_cn) : null,
    target_score_mt:
      rawProfile?.target_score_mt != null ? Number(rawProfile.target_score_mt) : null,
    target_score_essay:
      rawProfile?.target_score_essay != null ? Number(rawProfile.target_score_essay) : null,
    self_assessment_json:
      (rawProfile?.self_assessment_json as WorkspaceProfile["self_assessment_json"]) ?? null,
    writing_profile_json:
      (rawProfile?.writing_profile_json as WritingProfile | null) ?? null,
  };

  const [
    answersRes,
    dueCountRes,
    gradedEssaysCountRes,
    activeSimRes,
    recentEssaysRes,
    randomQuestionsRes,
    topicRowsRes,
    dueRowsRes,
    errRowsRes,
    globalCardsRes,
    flashcardDecksRes,
    queuedFlashcardsRes,
    formulasRes,
    examsRes,
    simsRes,
    essayThemesRes,
    refEssaysRes,
    savedEssaysRes,
    examHistoryRes,
    cutoffCoursesRes,
    pathwaysRes,
    inepInfoRes,
  ] = await Promise.all([
    supabase
      .from("user_answers")
      .select(
        "question_id, is_correct, confidence_level, is_favorite, answered_at, questions(area, discipline, topic, incidence_weight)",
      )
      .eq("user_id", user.id)
      .order("answered_at", { ascending: false })
      .limit(1500),
    supabase
      .from("review_queue")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .lte("next_review_at", nowIso),
    supabase
      .from("essays")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "graded"),
    supabase
      .from("simulations")
      .select("id, mode, remaining_seconds, started_at, state_json, exams(title)")
      .eq("user_id", user.id)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("essays")
      .select(
        "total_score, c1_score, c2_score, c3_score, c4_score, c5_score, evaluation_mode, created_at",
      )
      .eq("user_id", user.id)
      .eq("status", "graded")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.rpc("get_random_questions", {
      p_language: preferredLang,
      p_limit: 30,
    }),
    supabase.from("questions").select("topic").neq("topic", "Geral").limit(600),
    supabase
      .from("review_queue")
      .select(
        "id, interval_days, repetitions, question_id, questions(id, number, area, discipline, topic, context_md, statement_md, correct_option), flashcards(id, area, discipline, topic, front_md, back_md)",
      )
      .eq("user_id", user.id)
      .lte("next_review_at", nowIso)
      .order("next_review_at", { ascending: true })
      .limit(50),
    supabase
      .from("user_answers")
      .select(
        "id, question_id, selected_option, confidence_level, error_reason, feynman_note, answered_at, questions(number, area, discipline, topic, statement_md, correct_option)",
      )
      .eq("user_id", user.id)
      .or("is_correct.eq.false,confidence_level.neq.certeza")
      .order("answered_at", { ascending: false })
      .limit(80),
    supabase
      .from("flashcards")
      .select("id, area, discipline, topic, front_md, back_md")
      .is("user_id", null)
      .limit(60),
    supabase.rpc("get_flashcard_decks_summary"),
    supabase
      .from("review_queue")
      .select("flashcard_id")
      .eq("user_id", user.id)
      .not("flashcard_id", "is", null),
    supabase
      .from("formulas")
      .select("*")
      .order("discipline", { ascending: true })
      .order("title", { ascending: true }),
    supabase
      .from("exams")
      .select("id, year, application_type, day, title, total_questions, essay_theme, booklet_theme")
      .order("year", { ascending: false })
      .order("day", { ascending: true }),
    supabase
      .from("simulations")
      .select(
        "id, mode, status, started_at, finished_at, raw_score, estimated_tri_score, language_choice, exams(title)",
      )
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(30),
    supabase
      .from("essay_themes")
      .select("id, year, application_type, title, axis, theme_axis, source_type, supporting_texts_json")
      .order("source_type", { ascending: true })
      .order("year", { ascending: false }),
    supabase
      .from("reference_essays")
      .select("id, year, theme_title, author_label, essay_text, commentary_md")
      .order("year", { ascending: false }),
    supabase
      .from("essays")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("user_exam_history")
      .select("*")
      .eq("user_id", user.id)
      .order("year", { ascending: false }),
    supabase
      .from("cutoff_courses")
      .select("*")
      .order("cutoff_score", { ascending: false }),
    supabase
      .from("admission_pathways")
      .select("*")
      .order("region", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("inep_official_info")
      .select(
        "id, slug, section, category, title, summary, content_json, display_order, is_active, source_url, last_verified_at",
      )
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
  ]);

  const answers: WorkspaceUserAnswerSummary[] = [];
  const answeredIds = new Set<string>();
  const wrongIds = new Set<string>();
  const guessedIds = new Set<string>();
  const favoriteIds = new Set<string>();

  for (const row of answersRes.data ?? []) {
    const q = Array.isArray(row.questions) ? row.questions[0] : row.questions;
    answeredIds.add(row.question_id);
    if (!row.is_correct) wrongIds.add(row.question_id);
    if (row.confidence_level !== "certeza") guessedIds.add(row.question_id);
    if (row.is_favorite) favoriteIds.add(row.question_id);

    if (q) {
      answers.push({
        question_id: row.question_id,
        is_correct: Boolean(row.is_correct),
        confidence_level: row.confidence_level,
        is_favorite: Boolean(row.is_favorite),
        answered_at: row.answered_at,
        area: q.area as WorkspaceUserAnswerSummary["area"],
        discipline: q.discipline,
        topic: q.topic,
        incidence_weight: Number(q.incidence_weight ?? 1),
      });
    }
  }

  const initialQuestions: StudyQuestion[] = (
    (randomQuestionsRes.data ?? []) as Array<Record<string, unknown>>
  ).map((row) => ({
    id: String(row.id),
    number: Number(row.number),
    area: row.area as StudyQuestion["area"],
    discipline: String(row.discipline ?? ""),
    topic: String(row.topic ?? "Geral"),
    language: (row.language as string | null) ?? null,
    context_md: String(row.context_md ?? ""),
    statement_md: String(row.statement_md ?? ""),
    alternatives_json: (row.alternatives_json as StudyQuestion["alternatives_json"]) ?? [],
    correct_option: (row.correct_option as string | null) ?? null,
    is_annulled: Boolean(row.is_annulled),
    images_json: (row.images_json as string[]) ?? [],
    incidence_weight: Number(row.incidence_weight ?? 1),
    exam_year: Number(row.exam_year ?? 2024),
    application_type: String(row.application_type ?? "regular"),
  }));

  const qIds = initialQuestions.map((q) => q.id);
  const { data: cachedRows } = qIds.length
    ? await supabase
        .from("question_explanations_cache")
        .select("question_id")
        .in("question_id", qIds)
    : { data: [] };

  const cachedExplanationIds = (cachedRows ?? []).map((r) => String(r.question_id));

  const dueRows = dueRowsRes.data ?? [];
  const dueQuestionIds = Array.from(
    new Set(
      dueRows
        .map((r) => {
          const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
          return q?.id ?? r.question_id ?? null;
        })
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const feynmanByQ = new Map<
    string,
    { feynman_note: string | null; error_reason: string | null }
  >();
  if (dueQuestionIds.length > 0) {
    const { data: noteRows } = await supabase
      .from("user_answers")
      .select("question_id, feynman_note, error_reason, answered_at")
      .eq("user_id", user.id)
      .in("question_id", dueQuestionIds)
      .order("answered_at", { ascending: false });

    for (const row of noteRows ?? []) {
      const existing = feynmanByQ.get(row.question_id);
      if (!existing) {
        feynmanByQ.set(row.question_id, {
          feynman_note: row.feynman_note || null,
          error_reason: row.error_reason || null,
        });
      } else {
        if (!existing.feynman_note && row.feynman_note) {
          existing.feynman_note = row.feynman_note;
        }
        if (!existing.error_reason && row.error_reason) {
          existing.error_reason = row.error_reason;
        }
      }
    }
  }

  const dueItems: ReviewItem[] = dueRows.map((r) => {
    const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
    const fc = Array.isArray(r.flashcards) ? r.flashcards[0] : r.flashcards;
    const noteInfo = q?.id ? feynmanByQ.get(q.id) : undefined;
    return {
      id: r.id,
      interval_days: r.interval_days,
      repetitions: r.repetitions,
      question: q ?? null,
      flashcard: fc ?? null,
      feynman_note: noteInfo?.feynman_note ?? null,
      error_reason: noteInfo?.error_reason ?? null,
    };
  });

  const errorEntries: ErrorEntry[] = (errRowsRes.data ?? []).map((e) => ({
    id: e.id,
    question_id: e.question_id,
    selected_option: e.selected_option,
    confidence_level: e.confidence_level,
    error_reason: e.error_reason,
    feynman_note: e.feynman_note,
    answered_at: e.answered_at,
    question: Array.isArray(e.questions) ? e.questions[0] : e.questions,
  }));

  const simHistory: SimulationSummary[] = (simsRes.data ?? []).map((s) => {
    const ex = Array.isArray(s.exams) ? s.exams[0] : s.exams;
    return {
      id: s.id,
      mode: s.mode,
      status: s.status,
      started_at: s.started_at,
      finished_at: s.finished_at,
      raw_score: s.raw_score,
      estimated_tri_score: s.estimated_tri_score,
      language_choice: s.language_choice,
      exam_title: ex?.title ?? null,
    };
  });

  const activeSimRaw = activeSimRes.data;
  const activeSimExam = activeSimRaw
    ? Array.isArray(activeSimRaw.exams)
      ? activeSimRaw.exams[0]
      : activeSimRaw.exams
    : null;

  const cutoffCourses: CutoffCourse[] = (cutoffCoursesRes.data ?? []).map((c) => ({
    id: c.id,
    program: c.program,
    edition_year: Number(c.edition_year),
    institution_sigla: c.institution_sigla,
    institution_name: c.institution_name,
    uf: c.uf,
    city: c.city,
    campus: c.campus ?? null,
    course_name: c.course_name,
    degree: c.degree,
    shift: c.shift,
    modality_code: c.modality_code,
    modality_label: c.modality_label,
    weight_lc: Number(c.weight_lc ?? 1),
    weight_ch: Number(c.weight_ch ?? 1),
    weight_cn: Number(c.weight_cn ?? 1),
    weight_mt: Number(c.weight_mt ?? 1),
    weight_essay: Number(c.weight_essay ?? 1),
    min_lc: Number(c.min_lc ?? 0),
    min_ch: Number(c.min_ch ?? 0),
    min_cn: Number(c.min_cn ?? 0),
    min_mt: Number(c.min_mt ?? 0),
    min_essay: Number(c.min_essay ?? 0),
    cutoff_score: Number(c.cutoff_score),
    vacancies: c.vacancies != null ? Number(c.vacancies) : null,
    source_url: c.source_url ?? null,
    updated_at: c.updated_at,
  }));

  const admissionPathways: AdmissionPathway[] = (pathwaysRes.data ?? []).map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    region: p.region,
    uses_enem: Boolean(p.uses_enem),
    eligibility_rules_json: p.eligibility_rules_json,
    calendar_events_json: p.calendar_events_json,
    required_docs_json: p.required_docs_json,
    official_url: p.official_url,
    last_verified_at: p.last_verified_at,
  }));

  const availableTopics = Array.from(
    new Set((topicRowsRes.data ?? []).map((t) => t.topic).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "pt-BR"));

  const activeSimState = (activeSimRaw?.state_json ?? {}) as {
    answers?: Record<string, string>;
    questionIds?: string[];
  };
  const activeSimAnswered = activeSimState.answers
    ? Object.keys(activeSimState.answers).length
    : 0;
  const activeSimTotal = Array.isArray(activeSimState.questionIds)
    ? activeSimState.questionIds.length
    : 90;

  const flashcardDecks: FlashcardDeckSummary[] = (
    (flashcardDecksRes.data ?? []) as Array<Record<string, unknown>>
  ).map((d) => ({
    discipline: String(d.discipline ?? "Geral"),
    area: String(d.area ?? "LC"),
    total_cards: Number(d.total_cards ?? 0),
    topics_count: Number(d.topics_count ?? 0),
  }));

  const queuedFlashcardIds = (queuedFlashcardsRes.data ?? [])
    .map((r) => (r.flashcard_id ? String(r.flashcard_id) : null))
    .filter((id): id is string => Boolean(id));

  return {
    user: {
      id: user.id,
      email: user.email ?? null,
      name: userName,
      avatarUrl: userAvatar,
    },
    profile,
    aiEnabled,
    dashboard: {
      answers,
      dueCount: dueCountRes.count ?? 0,
      gradedEssaysCount: gradedEssaysCountRes.count ?? 0,
      activeSimulation: activeSimRaw
        ? {
            id: activeSimRaw.id,
            mode: activeSimRaw.mode,
            remaining_seconds: activeSimRaw.remaining_seconds,
            started_at: activeSimRaw.started_at,
            exam_title: activeSimExam?.title ?? null,
            answered_count: activeSimAnswered,
            total_questions: activeSimTotal,
          }
        : null,
      recentEssays: recentEssaysRes.data ?? [],
    },
    practice: {
      initialQuestions,
      availableTopics,
      answeredIds: Array.from(answeredIds),
      wrongIds: Array.from(wrongIds),
      guessedIds: Array.from(guessedIds),
      favoriteIds: Array.from(favoriteIds),
      cachedExplanationIds,
      dueItems,
      errorEntries,
      sampleFlashcards: (globalCardsRes.data ?? []) as GlobalFlashcard[],
      flashcardDecks,
      queuedFlashcardIds,
      formulas: (formulasRes.data ?? []) as FormulaItem[],
    },
    simulados: {
      exams: (examsRes.data ?? []) as ExamRow[],
      history: simHistory,
    },
    essay: {
      themes: (essayThemesRes.data ?? []) as EssayThemeRow[],
      referenceEssays: (refEssaysRes.data ?? []) as ReferenceEssayRow[],
      savedEssays: (savedEssaysRes.data ?? []) as SavedEssayRow[],
    },
    account: {
      examHistory: (examHistoryRes.data ?? []) as HistoryRecordView[],
      cutoffCourses,
      admissionPathways,
      inepInfo: (inepInfoRes.data ?? []) as InepOfficialInfoRow[],
    },
  };
}
