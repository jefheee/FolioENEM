import { isAiEnabled } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/supabase/require-user";
import { StudyWorkspace, type StudyQuestion } from "@/components/study/StudyWorkspace";

function shuffleQuestions<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default async function EstudarPage({
  searchParams,
}: {
  searchParams: Promise<{
    area?: string;
    year?: string;
    app?: string;
    topic?: string;
    sort?: string;
    status?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  const { supabase, user, profile } = await requireUser();
  const aiEnabled = isAiEnabled();

  const area = params.area ?? "";
  const year = params.year ?? "";
  const app = params.app ?? "";
  const topic = params.topic ?? "";
  const sort = params.sort ?? "incidence";
  const status = params.status ?? "all";
  const q = params.q ?? "";

  let query = supabase
    .from("questions")
    .select(
      "id, number, area, discipline, topic, language, context_md, statement_md, alternatives_json, correct_option, is_annulled, images_json, incidence_weight, exams!inner(year, application_type)",
    )
    .limit(120);

  if (area) query = query.eq("area", area);
  if (topic) query = query.eq("topic", topic);
  if (year) query = query.eq("exams.year", Number(year));
  if (app) query = query.eq("exams.application_type", app);
  if (q) query = query.or(`context_md.ilike.%${q}%,statement_md.ilike.%${q}%`);

  if (sort === "incidence") {
    query = query.order("incidence_weight", { ascending: false });
  } else {
    query = query.order("number", { ascending: true });
  }

  const [{ data: rawQuestions }, { data: userAns }, { data: topicRows }] =
    await Promise.all([
      query,
      supabase
        .from("user_answers")
        .select("question_id, is_correct, confidence_level, is_favorite")
        .eq("user_id", user.id),
      supabase
        .from("questions")
        .select("topic")
        .neq("topic", "Geral")
        .limit(500),
    ]);

  const preferredLang = profile?.preferred_language ?? "ingles";

  let mapped: StudyQuestion[] = (rawQuestions ?? [])
    .map((row) => {
      const ex = Array.isArray(row.exams) ? row.exams[0] : row.exams;
      return {
        id: row.id,
        number: row.number,
        area: row.area as StudyQuestion["area"],
        discipline: row.discipline,
        topic: row.topic,
        language: row.language,
        context_md: row.context_md,
        statement_md: row.statement_md,
        alternatives_json: row.alternatives_json,
        correct_option: row.correct_option,
        is_annulled: row.is_annulled,
        images_json: row.images_json ?? [],
        incidence_weight: Number(row.incidence_weight ?? 1),
        exam_year: ex?.year ?? 2023,
        application_type: ex?.application_type ?? "regular",
      };
    })
    .filter((item) => item.language === null || item.language === preferredLang);

  if (sort === "recent") {
    mapped = mapped.sort((a, b) => b.exam_year - a.exam_year || a.number - b.number);
  } else if (sort === "random") {
    mapped = shuffleQuestions(mapped);
  }

  const mappedIds = mapped.map((m) => m.id);
  const { data: cachedRows } = mappedIds.length
    ? await supabase
        .from("question_explanations_cache")
        .select("question_id")
        .in("question_id", mappedIds)
    : { data: [] };

  const cachedExplanationIds = (cachedRows ?? []).map((r) => r.question_id);

  const answeredIds: string[] = [];
  const wrongIds: string[] = [];
  const guessedIds: string[] = [];
  const favoriteIds: string[] = [];

  for (const a of userAns ?? []) {
    answeredIds.push(a.question_id);
    if (!a.is_correct) wrongIds.push(a.question_id);
    if (a.confidence_level !== "certeza") guessedIds.push(a.question_id);
    if (a.is_favorite) favoriteIds.push(a.question_id);
  }

  const availableTopics = Array.from(
    new Set((topicRows ?? []).map((t) => t.topic).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "pt-BR"));

  return (
    <StudyWorkspace
      questions={mapped}
      initialFilters={{ area, year, app, topic, sort, status, q }}
      availableTopics={availableTopics}
      answeredIds={answeredIds}
      wrongIds={wrongIds}
      guessedIds={guessedIds}
      favoriteIds={favoriteIds}
      cachedExplanationIds={cachedExplanationIds}
      aiEnabled={aiEnabled}
    />
  );
}
