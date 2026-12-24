"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const SubmitAnswerSchema = z.object({
  questionId: z.string().uuid(),
  selectedOption: z.enum(["A", "B", "C", "D", "E"]),
  confidenceLevel: z.enum(["certeza", "duvida_chute", "nao_sabia"]),
  timeSpentSeconds: z.number().int().min(0).max(36000),
});

export async function submitAnswer(input: z.infer<typeof SubmitAnswerSchema>) {
  const parsed = SubmitAnswerSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: q, error: qErr } = await supabase
    .from("questions")
    .select("id, correct_option, is_annulled")
    .eq("id", parsed.questionId)
    .single();
  if (qErr || !q) throw new Error("Questão não encontrada.");

  const isCorrect = q.is_annulled ? true : q.correct_option === parsed.selectedOption;

  const { data: answer, error: insErr } = await supabase
    .from("user_answers")
    .insert({
      user_id: user.id,
      question_id: parsed.questionId,
      selected_option: parsed.selectedOption,
      is_correct: isCorrect,
      confidence_level: parsed.confidenceLevel,
      time_spent_seconds: parsed.timeSpentSeconds,
    })
    .select("id, is_correct")
    .single();

  if (insErr) throw new Error(insErr.message);

  // Envia automaticamente para fila de revisão espaçada se errou ou marcou dúvida/não sabia
  if (!isCorrect || parsed.confidenceLevel !== "certeza") {
    const tomorrowIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { data: existingQueue } = await supabase
      .from("review_queue")
      .select("id")
      .eq("user_id", user.id)
      .eq("question_id", parsed.questionId)
      .maybeSingle();

    if (!existingQueue) {
      await supabase.from("review_queue").insert({
        user_id: user.id,
        question_id: parsed.questionId,
        next_review_at: tomorrowIso,
      });
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/revisao");

  return {
    answerId: answer.id,
    isCorrect,
    correctOption: q.correct_option,
    isAnnulled: q.is_annulled,
  };
}

const ErrorReasonSchema = z.object({
  answerId: z.string().uuid(),
  errorReason: z.enum([
    "base_teorica",
    "interpretacao",
    "distrator_pegadinha",
    "atencao_calculo",
    "tempo",
  ]),
});

export async function updateErrorReason(input: z.infer<typeof ErrorReasonSchema>) {
  const parsed = ErrorReasonSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { error } = await supabase
    .from("user_answers")
    .update({ error_reason: parsed.errorReason })
    .eq("id", parsed.answerId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/revisao");
  return { ok: true };
}

export async function toggleFavorite(answerId: string, nextValue: boolean) {
  const validId = z.string().uuid().parse(answerId);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { error } = await supabase
    .from("user_answers")
    .update({ is_favorite: Boolean(nextValue) })
    .eq("id", validId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function saveFeynmanNote(answerId: string, note: string) {
  const validId = z.string().uuid().parse(answerId);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const clean = note.trim().slice(0, 2000);
  const { error } = await supabase
    .from("user_answers")
    .update({ feynman_note: clean })
    .eq("id", validId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/revisao");
  return { ok: true, savedNote: clean };
}

const FlashcardSchema = z.object({
  questionId: z.string().uuid(),
  area: z.enum(["LC", "CH", "CN", "MT"]),
  discipline: z.string().min(1),
  topic: z.string().min(1),
  frontMd: z.string().trim().min(3).max(2000),
  backMd: z.string().trim().min(3).max(3000),
});

export async function createFlashcardFromQuestion(input: z.infer<typeof FlashcardSchema>) {
  const parsed = FlashcardSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { data: card, error } = await supabase
    .from("flashcards")
    .insert({
      user_id: user.id,
      area: parsed.area,
      discipline: parsed.discipline,
      topic: parsed.topic,
      front_md: parsed.frontMd,
      back_md: parsed.backMd,
      source_question_id: parsed.questionId,
    })
    .select("id")
    .single();

  if (error || !card) throw new Error(error?.message ?? "Erro ao criar flashcard.");

  await supabase.from("review_queue").insert({
    user_id: user.id,
    flashcard_id: card.id,
    next_review_at: new Date().toISOString(),
  });

  revalidatePath("/revisao");
  return { flashcardId: card.id };
}

const QuestionStudySupportSchema = z.object({
  area: z.enum(["LC", "CH", "CN", "MT"]),
  discipline: z.string().trim().max(120).optional().nullable(),
  topic: z.string().trim().max(160).optional().nullable(),
});

export interface StudySupportFormula {
  id: string;
  area: string;
  discipline: string;
  topic: string;
  title: string;
  latex: string;
  variables_json: Array<{ symbol: string; meaning: string; unit?: string }>;
  when_to_use: string;
  common_trap: string;
}

export interface StudySupportFlashcard {
  id: string;
  area: string;
  discipline: string;
  topic: string;
  front_md: string;
  back_md: string;
  user_id: string | null;
}

function normalizeForMatch(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function scoreSupportMatch(
  item: { discipline?: string | null; topic?: string | null },
  targetDiscipline: string,
  targetTopic: string,
): number {
  const itemDisc = normalizeForMatch(item.discipline);
  const itemTopic = normalizeForMatch(item.topic);
  let score = 0;

  if (targetTopic && targetTopic !== "geral" && itemTopic) {
    if (itemTopic === targetTopic) score += 12;
    else if (itemTopic.includes(targetTopic) || targetTopic.includes(itemTopic)) score += 8;
  }

  if (targetDiscipline && itemDisc) {
    if (itemDisc === targetDiscipline) score += 6;
    else if (itemDisc.includes(targetDiscipline) || targetDiscipline.includes(itemDisc)) score += 4;
  }

  return score;
}

/**
 * Busca apoio imediato do acervo (até 3 fórmulas + até 3 flashcards) para uma questão,
 * 100% sem IA, priorizando disciplina/tópico com fallback para a mesma área.
 */
export async function getQuestionStudySupport(
  input: z.infer<typeof QuestionStudySupportSchema>,
): Promise<{
  formulas: StudySupportFormula[];
  flashcards: StudySupportFlashcard[];
}> {
  const parsed = QuestionStudySupportSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const targetDisc = normalizeForMatch(parsed.discipline);
  const targetTopic = normalizeForMatch(parsed.topic);

  const [{ data: formulaRows }, { data: flashcardRows }] = await Promise.all([
    supabase
      .from("formulas")
      .select("id, area, discipline, topic, title, latex, variables_json, when_to_use, common_trap")
      .eq("area", parsed.area)
      .limit(80),
    supabase
      .from("flashcards")
      .select("id, area, discipline, topic, front_md, back_md, user_id")
      .eq("area", parsed.area)
      .or(`user_id.is.null,user_id.eq.${user.id}`)
      .limit(120),
  ]);

  const rankedFormulas = ((formulaRows ?? []) as StudySupportFormula[])
    .map((f) => ({
      item: f,
      score: scoreSupportMatch(f, targetDisc, targetTopic),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.item);

  const rankedFlashcards = ((flashcardRows ?? []) as StudySupportFlashcard[])
    .map((c) => ({
      item: c,
      score:
        scoreSupportMatch(c, targetDisc, targetTopic) +
        (c.user_id === user.id ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.item);

  return {
    formulas: rankedFormulas,
    flashcards: rankedFlashcards,
  };
}
