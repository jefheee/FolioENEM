"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildLocalSelfEvaluation,
  type CompetencyLevelScore,
} from "@/lib/pedagogy/essay-local-analyzer";
import { recalculateUserWritingProfile } from "@/lib/pedagogy/writing-profile";

const SaveEssaySchema = z.object({
  essayId: z.string().uuid().optional().nullable(),
  simulationId: z.string().uuid().optional().nullable(),
  examYear: z.number().int().min(2009).max(2030).optional().nullable(),
  themeTitle: z.string().trim().min(3).max(400),
  draftText: z.string().max(8000),
  finalText: z.string().max(8000),
  lineCount: z.number().int().min(0).max(60),
  origin: z.string().trim().max(40).optional().nullable(),
});

export async function saveEssayDraft(input: z.infer<typeof SaveEssaySchema>) {
  const parsed = SaveEssaySchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const payload = {
    user_id: user.id,
    simulation_id: parsed.simulationId ?? null,
    exam_year: parsed.examYear ?? null,
    theme_title: parsed.themeTitle,
    draft_text: parsed.draftText,
    final_text: parsed.finalText,
    line_count: parsed.lineCount,
    origin: parsed.origin ?? "studio",
    status: "draft" as const,
  };

  if (parsed.essayId) {
    const { error } = await supabase
      .from("essays")
      .update(payload)
      .eq("id", parsed.essayId)
      .eq("user_id", user.id);
    if (error) throw new Error(error.message);
    revalidatePath("/redacao");
    return { essayId: parsed.essayId };
  }

  const { data, error } = await supabase
    .from("essays")
    .insert(payload)
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Erro ao salvar rascunho.");
  revalidatePath("/redacao");
  return { essayId: data.id };
}

const CompetencyLevelSchema = z.union([
  z.literal(0),
  z.literal(40),
  z.literal(80),
  z.literal(120),
  z.literal(160),
  z.literal(200),
]);

const SaveEssaySelfEvaluationSchema = z.object({
  essayId: z.string().uuid().optional().nullable(),
  simulationId: z.string().uuid().optional().nullable(),
  examYear: z.number().int().min(2009).max(2030).optional().nullable(),
  themeTitle: z.string().trim().min(3).max(400),
  draftText: z.string().max(8000).optional(),
  finalText: z.string().trim().min(1).max(8000),
  lineCount: z.number().int().min(0).max(60).optional(),
  scores: z.object({
    c1: CompetencyLevelSchema,
    c2: CompetencyLevelSchema,
    c3: CompetencyLevelSchema,
    c4: CompetencyLevelSchema,
    c5: CompetencyLevelSchema,
  }),
  c5Checklist: z.object({
    agente: z.boolean(),
    acao: z.boolean(),
    meio_modo: z.boolean(),
    efeito: z.boolean(),
    detalhamento: z.boolean(),
  }),
  notes: z.string().max(2000).optional(),
});

export type SaveEssaySelfEvaluationInput = z.infer<typeof SaveEssaySelfEvaluationSchema>;

export async function saveEssaySelfEvaluation(input: SaveEssaySelfEvaluationInput) {
  const parsed = SaveEssaySelfEvaluationSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const evaluation = buildLocalSelfEvaluation({
    text: parsed.finalText,
    scores: parsed.scores as Record<"c1" | "c2" | "c3" | "c4" | "c5", CompetencyLevelScore>,
    c5Checklist: parsed.c5Checklist,
    notes: parsed.notes,
  });

  const payload = {
    user_id: user.id,
    simulation_id: parsed.simulationId ?? null,
    exam_year: parsed.examYear ?? null,
    theme_title: parsed.themeTitle,
    ...(parsed.draftText !== undefined ? { draft_text: parsed.draftText } : {}),
    final_text: parsed.finalText,
    line_count: parsed.lineCount ?? evaluation.metrics.estimatedLines,
    status: "graded" as const,
    evaluation_mode: "self" as const,
    grader_engine: "manual" as const,
    total_score: evaluation.totalScore,
    c1_score: parsed.scores.c1,
    c2_score: parsed.scores.c2,
    c3_score: parsed.scores.c3,
    c4_score: parsed.scores.c4,
    c5_score: parsed.scores.c5,
    ai_feedback_json: evaluation,
  };

  let savedId = parsed.essayId ?? null;
  if (savedId) {
    const { error } = await supabase
      .from("essays")
      .update(payload)
      .eq("id", savedId)
      .eq("user_id", user.id);
    if (error) throw new Error("Não foi possível salvar a autoavaliação da redação.");
  } else {
    const { data, error } = await supabase
      .from("essays")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) {
      throw new Error("Não foi possível salvar a autoavaliação da redação.");
    }
    savedId = data.id;
  }

  const writingProfile = await recalculateUserWritingProfile(
    supabase,
    user.id,
  ).catch(() => null);

  revalidatePath("/redacao");
  revalidatePath("/dashboard");

  return {
    essayId: savedId,
    totalScore: evaluation.totalScore,
    evaluation,
    writingProfile,
  };
}

const SaveManualAdjustmentSchema = z.object({
  essayId: z.string().uuid().optional().nullable(),
  themeTitle: z.string().trim().min(3).max(400),
  finalText: z.string().trim().min(1).max(12000),
  lineCount: z.number().int().min(0).max(60).optional(),
  scores: z.object({
    c1: CompetencyLevelSchema,
    c2: CompetencyLevelSchema,
    c3: CompetencyLevelSchema,
    c4: CompetencyLevelSchema,
    c5: CompetencyLevelSchema,
  }),
  notes: z.string().max(2000).optional(),
});

export async function saveEssayManualAdjustment(
  input: z.infer<typeof SaveManualAdjustmentSchema>,
) {
  const parsed = SaveManualAdjustmentSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const totalScore =
    parsed.scores.c1 +
    parsed.scores.c2 +
    parsed.scores.c3 +
    parsed.scores.c4 +
    parsed.scores.c5;

  const lineCount =
    parsed.lineCount ?? Math.max(1, Math.ceil(parsed.finalText.length / 70));

  const manualFeedback = {
    source: "manual",
    totalScore,
    scores: parsed.scores,
    notes: parsed.notes?.trim() ?? "",
    updatedAt: new Date().toISOString(),
  };

  const payload = {
    user_id: user.id,
    theme_title: parsed.themeTitle,
    final_text: parsed.finalText,
    line_count: lineCount,
    status: "graded" as const,
    evaluation_mode: "self" as const,
    grader_engine: "manual" as const,
    total_score: totalScore,
    c1_score: parsed.scores.c1,
    c2_score: parsed.scores.c2,
    c3_score: parsed.scores.c3,
    c4_score: parsed.scores.c4,
    c5_score: parsed.scores.c5,
    ai_feedback_json: manualFeedback,
  };

  let savedId = parsed.essayId ?? null;
  if (savedId) {
    const { error } = await supabase
      .from("essays")
      .update(payload)
      .eq("id", savedId)
      .eq("user_id", user.id);
    if (error) throw new Error("Não foi possível salvar o ajuste manual.");
  } else {
    const { data, error } = await supabase
      .from("essays")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) throw new Error("Não foi possível salvar o ajuste manual.");
    savedId = data.id;
  }

  const writingProfile = await recalculateUserWritingProfile(
    supabase,
    user.id,
  ).catch(() => null);

  revalidatePath("/redacao");
  revalidatePath("/dashboard");

  return {
    essayId: savedId,
    totalScore,
    writingProfile,
  };
}
