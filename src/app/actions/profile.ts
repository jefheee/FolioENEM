"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const MainBottleneckSchema = z.enum([
  "base_teorica",
  "tempo",
  "interpretacao",
  "redacao",
]);

const QuotaProfileSchema = z.object({
  escolaPublica: z.boolean().optional(),
  baixaRenda: z.boolean().optional(),
  ppi: z.boolean().optional(),
  pcd: z.boolean().optional(),
  scResident: z.boolean().optional(),
});

const CourseWeightsSchema = z.object({
  lc: z.number().min(0).max(20),
  ch: z.number().min(0).max(20),
  cn: z.number().min(0).max(20),
  mt: z.number().min(0).max(20),
  essay: z.number().min(0).max(20),
  referenceCutoff: z.number().min(0).max(1000).optional().nullable(),
  institutionSample: z.string().max(120).optional().nullable(),
});

const ProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  handle: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9_]+$/i, "Use apenas letras, números e underline.")
    .optional()
    .nullable(),
  targetCourse: z.string().trim().max(120).optional().nullable(),
  targetUf: z.string().trim().max(2).optional().nullable(),
  targetExamYear: z.number().int().min(2026).max(2035),
  preferredLanguage: z.enum(["ingles", "espanhol"]),
  themePreference: z.enum(["dark", "paper"]),
  dailyGoalQuestions: z.number().int().min(5).max(180),
  targetScoreLc: z.number().min(0).max(1000).optional().nullable(),
  targetScoreCh: z.number().min(0).max(1000).optional().nullable(),
  targetScoreCn: z.number().min(0).max(1000).optional().nullable(),
  targetScoreMt: z.number().min(0).max(1000).optional().nullable(),
  targetScoreEssay: z.number().int().min(0).max(1000).optional().nullable(),
  weeklyStudyHours: z.number().int().min(1).max(100).optional().nullable(),
  studyDaysPerWeek: z.number().int().min(1).max(7).optional().nullable(),
  mainBottleneck: MainBottleneckSchema.optional().nullable(),
  quotaProfile: QuotaProfileSchema.optional().nullable(),
  courseWeights: CourseWeightsSchema.optional().nullable(),
});

export async function updateProfile(input: z.infer<typeof ProfileSchema>) {
  const parsed = ProfileSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const updatePayload: Record<string, unknown> = {
    full_name: parsed.fullName,
    target_course: parsed.targetCourse || null,
    target_exam_year: parsed.targetExamYear,
    preferred_language: parsed.preferredLanguage,
    theme_preference: parsed.themePreference,
    daily_goal_questions: parsed.dailyGoalQuestions,
  };

  if (parsed.handle) {
    updatePayload.handle = parsed.handle.toLowerCase();
  }
  if (parsed.targetUf !== undefined) {
    updatePayload.target_uf = parsed.targetUf ? parsed.targetUf.toUpperCase() : "SC";
  }
  if (parsed.targetScoreLc !== undefined) {
    updatePayload.target_score_lc = parsed.targetScoreLc;
  }
  if (parsed.targetScoreCh !== undefined) {
    updatePayload.target_score_ch = parsed.targetScoreCh;
  }
  if (parsed.targetScoreCn !== undefined) {
    updatePayload.target_score_cn = parsed.targetScoreCn;
  }
  if (parsed.targetScoreMt !== undefined) {
    updatePayload.target_score_mt = parsed.targetScoreMt;
  }
  if (parsed.targetScoreEssay !== undefined) {
    updatePayload.target_score_essay = parsed.targetScoreEssay;
  }
  if (parsed.weeklyStudyHours !== undefined) {
    updatePayload.weekly_study_hours = parsed.weeklyStudyHours;
  }
  if (parsed.studyDaysPerWeek !== undefined && parsed.studyDaysPerWeek !== null) {
    updatePayload.study_days_per_week = parsed.studyDaysPerWeek;
  }
  if (parsed.mainBottleneck !== undefined) {
    updatePayload.main_bottleneck = parsed.mainBottleneck;
  }
  if (parsed.quotaProfile !== undefined) {
    updatePayload.quota_profile_json = parsed.quotaProfile;
  }
  if (parsed.courseWeights !== undefined) {
    updatePayload.course_weights_json = parsed.courseWeights;
  }

  const { error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/perfil");
  revalidatePath("/dashboard");
  revalidatePath("/historico");
  revalidatePath("/ingresso");
  return { ok: true };
}
