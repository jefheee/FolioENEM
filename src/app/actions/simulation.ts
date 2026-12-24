"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { estimateTriScore, type CalibratedItem } from "@/lib/pedagogy/irt";

const BookletThemeSchema = z.enum([
  "azul",
  "amarelo",
  "branco",
  "rosa",
  "verde",
  "cinza",
]);

const CreateSimulationSchema = z.object({
  mode: z.enum(["oficial_dia1", "oficial_dia2", "personalizado", "diagnostico"]),
  examId: z.string().uuid().optional().nullable(),
  essayOrder: z.enum(["inicio", "livre", "fim"]).default("livre"),
  languageChoice: z.enum(["ingles", "espanhol"]).default("ingles"),
  customAreas: z.array(z.enum(["LC", "CH", "CN", "MT"])).optional(),
  customCount: z.number().int().min(5).max(90).optional(),
  customMinutes: z.number().int().min(10).max(360).optional(),
  includeEssay: z.boolean().optional().default(false),
  essaySource: z.enum(["random", "inedito", "oficial"]).optional().default("random"),
  presetType: z.enum(["dia1_completo", "dia2_completo", "meio_simulado"]).optional(),
  bookletTheme: BookletThemeSchema.optional(),
});

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function drawExactLcQuestions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  language: "ingles" | "espanhol",
  foreignCount: number,
  generalCount: number,
): Promise<string[]> {
  const [{ data: foreignRows }, { data: generalRows }, { data: answeredRows }] =
    await Promise.all([
      supabase
        .from("questions")
        .select("id")
        .eq("area", "LC")
        .eq("language", language),
      supabase
        .from("questions")
        .select("id")
        .eq("area", "LC")
        .is("language", null),
      supabase
        .from("user_answers")
        .select("question_id")
        .eq("user_id", userId),
    ]);

  const answeredSet = new Set(
    ((answeredRows ?? []) as Array<{ question_id: string }>).map((r) =>
      String(r.question_id),
    ),
  );

  const pickPrioritizingUnanswered = (
    rows: Array<{ id: string }> | null,
    limit: number,
  ): string[] => {
    const all = (rows ?? []).map((r) => String(r.id));
    const unseen = shuffleIds(all.filter((id) => !answeredSet.has(id)));
    const seen = shuffleIds(all.filter((id) => answeredSet.has(id)));
    return [...unseen, ...seen].slice(0, limit);
  };

  const foreignPicked = pickPrioritizingUnanswered(foreignRows, foreignCount);
  const generalPicked = pickPrioritizingUnanswered(generalRows, generalCount);
  return [...foreignPicked, ...generalPicked];
}

async function drawRandomQuestionsForArea(
  supabase: Awaited<ReturnType<typeof createClient>>,
  area: "LC" | "CH" | "CN" | "MT",
  language: "ingles" | "espanhol",
  limit: number,
  excludeIds: string[] = [],
): Promise<string[]> {
  if (limit <= 0) return [];

  const { data: unseenRows } = await supabase.rpc("get_random_questions", {
    p_area: area,
    p_status: "unanswered",
    p_language: language,
    p_limit: limit,
    p_exclude_ids: excludeIds.length > 0 ? excludeIds : null,
  });

  const picked: string[] = ((unseenRows ?? []) as Array<{ id: string }>).map((r) =>
    String(r.id),
  );

  if (picked.length < limit) {
    const remaining = limit - picked.length;
    const combinedExclude = [...excludeIds, ...picked];
    const { data: fallbackRows } = await supabase.rpc("get_random_questions", {
      p_area: area,
      p_status: "all",
      p_language: language,
      p_limit: remaining,
      p_exclude_ids: combinedExclude.length > 0 ? combinedExclude : null,
    });

    for (const r of (fallbackRows ?? []) as Array<{ id: string }>) {
      const id = String(r.id);
      if (!picked.includes(id)) {
        picked.push(id);
      }
    }
  }

  return picked;
}

export async function createSimulation(input: z.input<typeof CreateSimulationSchema>) {
  const parsed = CreateSimulationSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  let questionIds: string[] = [];
  let durationSeconds = 19800; // 5h30 padrão Dia 1
  let customEssayTheme: string | null = null;
  let customEssaySupportingTexts: unknown[] | null = null;

  if (parsed.mode === "oficial_dia1" || parsed.mode === "oficial_dia2") {
    if (!parsed.examId) throw new Error("Selecione um caderno oficial.");
    durationSeconds = parsed.mode === "oficial_dia1" ? 19800 : 18000; // 5h30 vs 5h00

    const { data: qs, error } = await supabase
      .from("questions")
      .select("id, number, language")
      .eq("exam_id", parsed.examId)
      .order("number", { ascending: true });

    if (error || !qs?.length) throw new Error("Caderno sem questões disponíveis.");

    questionIds = qs
      .filter((q) => q.language === null || q.language === parsed.languageChoice)
      .map((q) => q.id);
  } else if (parsed.mode === "diagnostico") {
    // Mini-Simulado Diagnóstico: 4 questões de cada área (LC, CH, CN, MT) = 16 questões, 45 min
    durationSeconds = 45 * 60;
    const diagnosticAreas = ["LC", "CH", "CN", "MT"] as const;

    const perArea = await Promise.all(
      diagnosticAreas.map((area) =>
        drawRandomQuestionsForArea(supabase, area, parsed.languageChoice, 4),
      ),
    );
    questionIds = perArea.flat();

    if (questionIds.length === 0) {
      throw new Error("Não há questões suficientes no acervo para gerar o diagnóstico.");
    }
  } else {
    const orderedAreaPool: Array<"LC" | "CH" | "CN" | "MT"> = ["LC", "CH", "CN", "MT"];
    const requestedAreas = parsed.customAreas?.length
      ? orderedAreaPool.filter((a) => parsed.customAreas!.includes(a))
      : orderedAreaPool;
    const areas = requestedAreas.length > 0 ? requestedAreas : orderedAreaPool;
    const count = parsed.customCount ?? 30;
    durationSeconds = (parsed.customMinutes ?? 90) * 60;

    const isDia1Preset =
      parsed.presetType === "dia1_completo" ||
      (areas.length === 2 && areas[0] === "LC" && areas[1] === "CH" && count === 90);

    if (isDia1Preset) {
      const [lcIds, chIds] = await Promise.all([
        drawExactLcQuestions(supabase, user.id, parsed.languageChoice, 5, 40),
        drawRandomQuestionsForArea(supabase, "CH", parsed.languageChoice, 45),
      ]);
      questionIds = [...lcIds, ...chIds];
    } else {
      const baseQuota = Math.floor(count / areas.length);
      const remainder = count % areas.length;

      const perArea = await Promise.all(
        areas.map((area, idx) =>
          drawRandomQuestionsForArea(
            supabase,
            area,
            parsed.languageChoice,
            baseQuota + (idx < remainder ? 1 : 0),
          ),
        ),
      );

      questionIds = perArea.flat();

      // Se alguma área tinha menos questões que a cota, completa com as demais áreas
      if (questionIds.length < count) {
        for (const area of areas) {
          if (questionIds.length >= count) break;
          const extra = await drawRandomQuestionsForArea(
            supabase,
            area,
            parsed.languageChoice,
            count - questionIds.length,
            questionIds,
          );
          questionIds.push(...extra);
        }
      }
    }

    if (questionIds.length === 0) {
      throw new Error("Nenhuma questão encontrada para os filtros.");
    }
  }

  if (parsed.includeEssay && parsed.mode !== "oficial_dia1" && parsed.mode !== "oficial_dia2") {
    let query = supabase
      .from("essay_themes")
      .select("id, title, source_type, supporting_texts_json");
    if (parsed.essaySource === "inedito" || parsed.essaySource === "oficial") {
      query = query.eq("source_type", parsed.essaySource);
    }
    let { data: themes } = await query;

    if (!themes || themes.length === 0) {
      const fallback = await supabase
        .from("essay_themes")
        .select("id, title, source_type, supporting_texts_json");
      themes = fallback.data;
    }

    if (themes && themes.length > 0) {
      const pickedTheme = themes[Math.floor(Math.random() * themes.length)];
      customEssayTheme = pickedTheme.title ?? null;
      customEssaySupportingTexts = Array.isArray(pickedTheme.supporting_texts_json)
        ? pickedTheme.supporting_texts_json
        : [];
    } else {
      customEssayTheme =
        "Desafios para a valorização da educação e inclusão digital no Brasil contemporâneo";
      customEssaySupportingTexts = [];
    }
  }

  const initialState: Record<string, unknown> = {
    questionIds,
    answers: {},
    crossed: {},
    flagged: [],
    highlights: {},
    drawingsByPage: {},
    fontScale: 1,
    currentPage: 0,
    essayDraft: "",
    essayFinal: "",
  };

  if (parsed.bookletTheme) {
    initialState.bookletTheme = parsed.bookletTheme;
  }
  if (customEssayTheme) {
    initialState.customEssayTheme = customEssayTheme;
    initialState.customEssaySupportingTexts = customEssaySupportingTexts ?? [];
  }

  const { data: sim, error: insErr } = await supabase
    .from("simulations")
    .insert({
      user_id: user.id,
      mode: parsed.mode,
      exam_id: parsed.examId ?? null,
      status: "in_progress",
      essay_order: parsed.essayOrder,
      language_choice: parsed.languageChoice,
      duration_seconds: durationSeconds,
      remaining_seconds: durationSeconds,
      state_json: initialState,
    })
    .select("id")
    .single();

  if (insErr || !sim) throw new Error(insErr?.message ?? "Erro ao iniciar simulado.");
  revalidatePath("/simulados");
  revalidatePath("/dashboard");
  return { simulationId: sim.id };
}

export async function saveSimulationState(
  simulationId: string,
  remainingSeconds: number,
  stateJson: Record<string, unknown>,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: existing } = await supabase
    .from("simulations")
    .select("state_json")
    .eq("id", simulationId)
    .eq("user_id", user.id)
    .maybeSingle();

  const prevState = (existing?.state_json ?? {}) as Record<string, unknown>;
  const mergedState: Record<string, unknown> = {
    ...prevState,
    ...stateJson,
  };

  const { error } = await supabase
    .from("simulations")
    .update({
      remaining_seconds: Math.max(0, Math.round(remainingSeconds)),
      state_json: mergedState,
    })
    .eq("id", simulationId)
    .eq("user_id", user.id)
    .eq("status", "in_progress");

  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function finishSimulation(
  simulationId: string,
  remainingSeconds: number,
  finalState: {
    questionIds: string[];
    answers: Record<string, string>;
    crossed?: Record<string, string[]>;
    flagged?: string[];
    highlights?: Record<string, string[]>;
    drawingsByPage?: Record<string, unknown>;
    fontScale?: number;
    currentPage?: number;
    bookletTheme?: string;
    customEssayTheme?: string | null;
    customEssaySupportingTexts?: unknown[] | null;
    essayDraft?: string;
    essayFinal?: string;
  },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: existingSim } = await supabase
    .from("simulations")
    .select("state_json")
    .eq("id", simulationId)
    .eq("user_id", user.id)
    .maybeSingle();

  const prevState = (existingSim?.state_json ?? {}) as Record<string, unknown>;

  const { data: questions } = await supabase
    .from("questions")
    .select("id, correct_option, is_annulled, difficulty_param, discrimination_param, guessing_param")
    .in("id", finalState.questionIds);

  const qMap = new Map((questions ?? []).map((q) => [q.id, q]));
  let rawScore = 0;
  const irtItems: CalibratedItem[] = [];
  const answerRows: Array<Record<string, unknown>> = [];

  for (const qId of finalState.questionIds) {
    const q = qMap.get(qId);
    if (!q) continue;
    const selected = finalState.answers[qId];
    const isCorrect = q.is_annulled ? true : Boolean(selected && selected === q.correct_option);
    if (selected && isCorrect) rawScore += 1;

    if (selected) {
      irtItems.push({
        a: Number(q.discrimination_param ?? 1.2),
        b: Number(q.difficulty_param ?? 0),
        c: Number(q.guessing_param ?? 0.2),
        correct: isCorrect,
      });
      answerRows.push({
        user_id: user.id,
        question_id: qId,
        simulation_id: simulationId,
        selected_option: selected,
        is_correct: isCorrect,
        confidence_level: "certeza",
        time_spent_seconds: 0,
      });
    }
  }

  if (answerRows.length > 0) {
    await supabase.from("user_answers").insert(answerRows);
  }

  const { triScore, coherencePct } = estimateTriScore(irtItems);

  const { error } = await supabase
    .from("simulations")
    .update({
      status: "completed",
      finished_at: new Date().toISOString(),
      remaining_seconds: Math.max(0, Math.round(remainingSeconds)),
      raw_score: rawScore,
      estimated_tri_score: triScore,
      state_json: {
        ...prevState,
        ...finalState,
        coherencePct,
      },
    })
    .eq("id", simulationId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath(`/simulados/${simulationId}`);
  revalidatePath("/simulados");
  revalidatePath("/dashboard");

  return { rawScore, triScore, coherencePct };
}

export async function sendSimulationErrorsToReview(questionIds: string[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  if (questionIds.length === 0) return { count: 0 };

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const rows = questionIds.map((qId) => ({
    user_id: user.id,
    question_id: qId,
    next_review_at: tomorrow,
  }));

  await supabase
    .from("review_queue")
    .upsert(rows, { onConflict: "user_id,question_id", ignoreDuplicates: true });

  revalidatePath("/revisao");
  return { count: rows.length };
}
