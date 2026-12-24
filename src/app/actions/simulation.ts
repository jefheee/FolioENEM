"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { estimateTriScore, type CalibratedItem } from "@/lib/pedagogy/irt";

const CreateSimulationSchema = z.object({
  mode: z.enum(["oficial_dia1", "oficial_dia2", "personalizado", "diagnostico"]),
  examId: z.string().uuid().optional().nullable(),
  essayOrder: z.enum(["inicio", "livre", "fim"]).default("livre"),
  languageChoice: z.enum(["ingles", "espanhol"]).default("ingles"),
  customAreas: z.array(z.enum(["LC", "CH", "CN", "MT"])).optional(),
  customCount: z.number().int().min(5).max(90).optional(),
  customMinutes: z.number().int().min(10).max(360).optional(),
});

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function createSimulation(input: z.infer<typeof CreateSimulationSchema>) {
  const parsed = CreateSimulationSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  let questionIds: string[] = [];
  let durationSeconds = 19800; // 5h30 padrão Dia 1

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

    const results = await Promise.all(
      diagnosticAreas.map((area) =>
        supabase
          .from("questions")
          .select("id, language")
          .eq("area", area)
          .limit(120),
      ),
    );

    const selected: string[] = [];
    for (let idx = 0; idx < diagnosticAreas.length; idx++) {
      const { data: areaRows, error: areaErr } = results[idx];
      if (areaErr || !areaRows?.length) continue;

      const eligible = areaRows.filter(
        (q) => q.language === null || q.language === parsed.languageChoice,
      );
      shuffleInPlace(eligible);
      selected.push(...eligible.slice(0, 4).map((q) => q.id));
    }

    if (selected.length === 0) {
      throw new Error("Não há questões suficientes no acervo para gerar o diagnóstico.");
    }
    questionIds = selected;
  } else {
    const areas = parsed.customAreas?.length ? parsed.customAreas : ["LC", "CH", "CN", "MT"];
    const count = parsed.customCount ?? 30;
    durationSeconds = (parsed.customMinutes ?? 90) * 60;

    const { data: qs, error } = await supabase
      .from("questions")
      .select("id, language")
      .in("area", areas)
      .limit(400);

    if (error || !qs?.length) throw new Error("Nenhuma questão encontrada para os filtros.");

    const filtered = qs.filter((q) => q.language === null || q.language === parsed.languageChoice);
    shuffleInPlace(filtered);
    questionIds = filtered.slice(0, count).map((q) => q.id);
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
      state_json: {
        questionIds,
        answers: {},
        crossed: {},
        flagged: [],
        highlights: {},
        essayDraft: "",
        essayFinal: "",
      },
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

  const { error } = await supabase
    .from("simulations")
    .update({
      remaining_seconds: Math.max(0, Math.round(remainingSeconds)),
      state_json: stateJson,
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
    essayDraft?: string;
    essayFinal?: string;
  },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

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
      state_json: { ...finalState, coherencePct },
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
