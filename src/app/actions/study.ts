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
    await supabase.from("review_queue").upsert(
      {
        user_id: user.id,
        question_id: parsed.questionId,
        next_review_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      },
      { onConflict: "user_id,question_id", ignoreDuplicates: true },
    );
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { error } = await supabase
    .from("user_answers")
    .update({ is_favorite: nextValue })
    .eq("id", answerId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function saveFeynmanNote(answerId: string, note: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const clean = note.trim().slice(0, 2000);
  const { error } = await supabase
    .from("user_answers")
    .update({ feynman_note: clean })
    .eq("id", answerId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  return { ok: true };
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
