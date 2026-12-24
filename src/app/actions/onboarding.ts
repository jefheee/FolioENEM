"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createSimulation } from "@/app/actions/simulation";

const SelfAssessmentLevelSchema = z.enum(["iniciante", "intermediario", "avancado"]);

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

const InitialHistorySchema = z.object({
  year: z.number().int().min(2009).max(2030),
  registrationNumber: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable()
    .transform((v) => {
      if (!v) return null;
      const digits = v.replace(/\D/g, "");
      return digits.length === 12 ? digits : null;
    }),
  languageChoice: z.enum(["ingles", "espanhol"]).optional().nullable(),
  lcScore: z.number().min(0).max(1000).optional().nullable(),
  chScore: z.number().min(0).max(1000).optional().nullable(),
  cnScore: z.number().min(0).max(1000).optional().nullable(),
  mtScore: z.number().min(0).max(1000).optional().nullable(),
  essayScore: z.number().min(0).max(1000).optional().nullable(),
  c1Score: z.number().int().min(0).max(200).optional().nullable(),
  c2Score: z.number().int().min(0).max(200).optional().nullable(),
  c3Score: z.number().int().min(0).max(200).optional().nullable(),
  c4Score: z.number().int().min(0).max(200).optional().nullable(),
  c5Score: z.number().int().min(0).max(200).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
});

const SelfAssessmentInputSchema = z
  .object({
    LC: SelfAssessmentLevelSchema.optional(),
    CH: SelfAssessmentLevelSchema.optional(),
    CN: SelfAssessmentLevelSchema.optional(),
    MT: SelfAssessmentLevelSchema.optional(),
    REDACAO: SelfAssessmentLevelSchema.optional(),
    lc: SelfAssessmentLevelSchema.optional(),
    ch: SelfAssessmentLevelSchema.optional(),
    cn: SelfAssessmentLevelSchema.optional(),
    mt: SelfAssessmentLevelSchema.optional(),
    redacao: SelfAssessmentLevelSchema.optional(),
  })
  .transform((val) => {
    const normalized: Partial<
      Record<"LC" | "CH" | "CN" | "MT" | "REDACAO", z.infer<typeof SelfAssessmentLevelSchema>>
    > = {};
    const lc = val.LC ?? val.lc;
    const ch = val.CH ?? val.ch;
    const cn = val.CN ?? val.cn;
    const mt = val.MT ?? val.mt;
    const red = val.REDACAO ?? val.redacao;
    if (lc) normalized.LC = lc;
    if (ch) normalized.CH = ch;
    if (cn) normalized.CN = cn;
    if (mt) normalized.MT = mt;
    if (red) normalized.REDACAO = red;
    return normalized;
  });

const CompleteOnboardingSchema = z.object({
  hasPreviousEnem: z.boolean(),
  targetCourse: z.string().trim().max(120).optional().nullable(),
  targetUf: z.string().trim().max(2).optional().nullable(),
  targetScoreLc: z.number().min(0).max(1000).optional().nullable(),
  targetScoreCh: z.number().min(0).max(1000).optional().nullable(),
  targetScoreCn: z.number().min(0).max(1000).optional().nullable(),
  targetScoreMt: z.number().min(0).max(1000).optional().nullable(),
  targetScoreEssay: z.number().int().min(0).max(1000).optional().nullable(),
  weeklyStudyHours: z.number().int().min(1).max(100).default(10),
  studyDaysPerWeek: z.number().int().min(1).max(7).optional().nullable(),
  dailyGoalQuestions: z.number().int().min(5).max(180).optional().nullable(),
  mainBottleneck: MainBottleneckSchema.optional().nullable(),
  quotaProfile: QuotaProfileSchema.optional().nullable(),
  courseWeights: CourseWeightsSchema.optional().nullable(),
  preferredLanguage: z.enum(["ingles", "espanhol"]).default("ingles"),
  selfAssessment: SelfAssessmentInputSchema.optional().nullable(),
  initialHistory: InitialHistorySchema.optional().nullable(),
});

export type CompleteOnboardingInput = z.input<typeof CompleteOnboardingSchema>;

export async function completeOnboarding(input: CompleteOnboardingInput) {
  const parsed = CompleteOnboardingSchema.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const updatePayload: Record<string, unknown> = {
    onboarding_completed: true,
    has_previous_enem: parsed.hasPreviousEnem,
    target_course: parsed.targetCourse || null,
    target_uf: parsed.targetUf ? parsed.targetUf.toUpperCase() : "SC",
    target_score_lc: parsed.targetScoreLc ?? null,
    target_score_ch: parsed.targetScoreCh ?? null,
    target_score_cn: parsed.targetScoreCn ?? null,
    target_score_mt: parsed.targetScoreMt ?? null,
    target_score_essay: parsed.targetScoreEssay ?? null,
    weekly_study_hours: parsed.weeklyStudyHours,
    preferred_language: parsed.preferredLanguage,
    self_assessment_json: parsed.selfAssessment ?? {},
  };

  if (parsed.studyDaysPerWeek !== undefined && parsed.studyDaysPerWeek !== null) {
    updatePayload.study_days_per_week = parsed.studyDaysPerWeek;
  }
  if (parsed.dailyGoalQuestions !== undefined && parsed.dailyGoalQuestions !== null) {
    updatePayload.daily_goal_questions = parsed.dailyGoalQuestions;
  }
  if (parsed.mainBottleneck !== undefined) {
    updatePayload.main_bottleneck = parsed.mainBottleneck ?? null;
  }
  if (parsed.quotaProfile !== undefined) {
    updatePayload.quota_profile_json = parsed.quotaProfile ?? null;
  }
  if (parsed.courseWeights !== undefined) {
    updatePayload.course_weights_json = parsed.courseWeights ?? null;
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", user.id);

  if (profileError) {
    throw new Error("Não foi possível salvar suas configurações iniciais.");
  }

  if (parsed.initialHistory) {
    const h = parsed.initialHistory;
    const { error: historyError } = await supabase.from("user_exam_history").upsert(
      {
        user_id: user.id,
        year: h.year,
        registration_number: h.registrationNumber ?? null,
        language_choice: h.languageChoice ?? parsed.preferredLanguage,
        lc_score: h.lcScore ?? null,
        ch_score: h.chScore ?? null,
        cn_score: h.cnScore ?? null,
        mt_score: h.mtScore ?? null,
        essay_score:
          h.essayScore !== undefined && h.essayScore !== null
            ? Math.round(h.essayScore)
            : null,
        c1_score: h.c1Score ?? null,
        c2_score: h.c2Score ?? null,
        c3_score: h.c3Score ?? null,
        c4_score: h.c4Score ?? null,
        c5_score: h.c5Score ?? null,
        notes: h.notes?.trim() || null,
      },
      { onConflict: "user_id,year" },
    );

    if (historyError) {
      throw new Error("Perfil salvo, mas houve erro ao registrar sua edição anterior do ENEM.");
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/historico");
  revalidatePath("/perfil");
  revalidatePath("/onboarding");

  return { ok: true };
}

export async function skipOnboarding() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  const { error } = await supabase
    .from("profiles")
    .update({ onboarding_completed: true })
    .eq("id", user.id);

  if (error) {
    throw new Error("Não foi possível atualizar o status de onboarding.");
  }

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function createDiagnosticSimulation(
  languageChoice?: "ingles" | "espanhol",
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Não autenticado.");

  let resolvedLanguage = languageChoice;
  if (!resolvedLanguage) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("preferred_language")
      .eq("id", user.id)
      .maybeSingle();
    resolvedLanguage =
      profile?.preferred_language === "espanhol" ? "espanhol" : "ingles";
  }

  const validLanguage = z.enum(["ingles", "espanhol"]).parse(resolvedLanguage);

  return createSimulation({
    mode: "diagnostico",
    languageChoice: validLanguage,
    essayOrder: "livre",
    includeEssay: false,
  });
}
