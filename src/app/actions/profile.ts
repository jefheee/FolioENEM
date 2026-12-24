"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const ProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  handle: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9_]+$/i, "Use apenas letras, números e underline."),
  targetCourse: z.string().trim().max(120).optional().nullable(),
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
    handle: parsed.handle.toLowerCase(),
    target_course: parsed.targetCourse || null,
    target_exam_year: parsed.targetExamYear,
    preferred_language: parsed.preferredLanguage,
    theme_preference: parsed.themePreference,
    daily_goal_questions: parsed.dailyGoalQuestions,
  };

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

  const { error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/perfil");
  revalidatePath("/dashboard");
  revalidatePath("/historico");
  return { ok: true };
}
