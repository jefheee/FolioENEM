import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  generateStructuredJson,
  isAiEnabled,
  sanitizeUserPromptInput,
} from "@/lib/ai/gemini";
import { checkAndRecordAiUsage } from "@/lib/ai/rate-limit";
import {
  ESSAY_GRADE_JSON_SCHEMA,
  ESSAY_GRADER_SYSTEM_PROMPT,
} from "@/lib/ai/essay-rubric";
import {
  autoGradeEssay,
  type AutoEssayGradeResult,
} from "@/lib/pedagogy/essay-auto-grader";
import { recalculateUserWritingProfile } from "@/lib/pedagogy/writing-profile";

const RequestSchema = z.object({
  essayId: z.string().uuid().optional().nullable(),
  simulationId: z.string().uuid().optional().nullable(),
  examYear: z.number().int().min(2009).max(2030).optional().nullable(),
  themeTitle: z
    .string()
    .trim()
    .min(3, "Informe o tema da redação (mínimo 3 caracteres).")
    .max(400),
  text: z
    .string()
    .trim()
    .min(20, "Escreva pelo menos 8 linhas para enviar à correção.")
    .max(12000),
  lineCount: z.number().int().min(1).max(60).optional().nullable(),
  supportingTexts: z.array(z.string()).optional().nullable(),
  origin: z.string().trim().max(40).optional().nullable(),
  preferLocal: z.boolean().optional().default(false),
});

const ScoreLevel = z.union([
  z.literal(0),
  z.literal(40),
  z.literal(80),
  z.literal(120),
  z.literal(160),
  z.literal(200),
]);

const GradeOutputSchema = z.object({
  risk_alert: z.object({
    has_risk: z.boolean(),
    reason: z.string(),
    evidence: z.string(),
  }),
  c1: z.object({
    score: ScoreLevel,
    justification: z.string(),
    recurring_errors: z.array(z.string()),
  }),
  c2: z.object({
    score: ScoreLevel,
    justification: z.string(),
    repertoire_evaluation: z.string(),
  }),
  c3: z.object({
    score: ScoreLevel,
    justification: z.string(),
    project_strengths_and_gaps: z.string(),
  }),
  c4: z.object({
    score: ScoreLevel,
    justification: z.string(),
    cohesion_notes: z.string(),
  }),
  c5: z.object({
    score: ScoreLevel,
    justification: z.string(),
    elements: z.object({
      agente: z.boolean(),
      acao: z.boolean(),
      meio_modo: z.boolean(),
      efeito: z.boolean(),
      detalhamento: z.boolean(),
    }),
  }),
  highlights: z.array(
    z.object({
      excerpt: z.string(),
      competence: z.enum(["C1", "C2", "C3", "C4", "C5"]),
      issue: z.string(),
      rewrite_suggestion: z.string(),
    }),
  ),
  overall_summary: z.string(),
  priority_next_steps: z.array(z.string()),
});

function mapAutoGradeToUnifiedGrade(auto: AutoEssayGradeResult) {
  return {
    risk_alert: {
      has_risk: auto.riskAlert.hasRisk,
      reason: auto.riskAlert.reason,
      evidence: auto.riskAlert.evidence,
    },
    c1: {
      score: auto.scores.c1,
      justification: auto.justifications.c1,
      recurring_errors: auto.highlights
        .filter((h) => h.competence === "C1")
        .map((h) => `${h.issue}: "${h.excerpt}"`),
    },
    c2: {
      score: auto.scores.c2,
      justification: auto.justifications.c2,
      repertoire_evaluation: auto.justifications.c2,
    },
    c3: {
      score: auto.scores.c3,
      justification: auto.justifications.c3,
      project_strengths_and_gaps: auto.justifications.c3,
    },
    c4: {
      score: auto.scores.c4,
      justification: auto.justifications.c4,
      cohesion_notes:
        auto.repeatedConnectives.length > 0
          ? `Conectivos repetidos: ${auto.repeatedConnectives
              .map((r) => `${r.term} (${r.count}x)`)
              .join(", ")}.`
          : auto.justifications.c4,
    },
    c5: {
      score: auto.scores.c5,
      justification: auto.justifications.c5,
      elements: auto.c5Elements,
    },
    highlights: auto.highlights.map((h) => ({
      excerpt: h.excerpt,
      competence: h.competence,
      issue: h.issue,
      rewrite_suggestion: h.rewriteSuggestion,
    })),
    overall_summary: `Correção automática concluída com ${auto.totalScore}/1000 pontos (~${auto.metrics.estimatedLines} linhas, ${auto.metrics.wordCount} palavras, ${auto.metrics.paragraphCount} parágrafos).`,
    priority_next_steps: auto.suggestions,
    repeatedConnectives: auto.repeatedConnectives,
    strengths: auto.strengths,
    improvements: auto.improvements,
    metrics: auto.metrics,
  };
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      const firstMsg =
        parsed.error.issues[0]?.message ??
        "Escreva pelo menos 8 linhas e informe um tema válido para corrigir.";
      return NextResponse.json({ error: firstMsg }, { status: 400 });
    }

    const {
      essayId,
      simulationId,
      examYear,
      themeTitle,
      text,
      lineCount,
      supportingTexts,
      origin,
      preferLocal,
    } = parsed.data;

    const estimatedLines =
      lineCount ?? Math.max(1, Math.ceil(text.trim().length / 70));
    if (estimatedLines < 8 && text.trim().split(/\s+/).length < 45) {
      return NextResponse.json(
        { error: "Escreva pelo menos 8 linhas para enviar à correção." },
        { status: 400 },
      );
    }

    const safeText = sanitizeUserPromptInput(text);

    let engine: "gemini" | "local" = "local";
    let modelVersion: string | null = null;
    let gradePayload: Record<string, unknown> | null = null;
    let totalScore = 0;
    let c1Score = 0;
    let c2Score = 0;
    let c3Score = 0;
    let c4Score = 0;
    let c5Score = 0;

    if (isAiEnabled() && !preferLocal) {
      const rate = await checkAndRecordAiUsage(user.id, "grade_essay");
      if (rate.allowed) {
        try {
          const userInput = `Tema oficial / proposto: ${themeTitle}
Linhas estimadas na folha pautada: ${estimatedLines} (regra oficial: mínimo 8 linhas para não anular por texto insuficiente; máximo 30 linhas).

<redacao_candidato>
${safeText}
</redacao_candidato>`;

          const { data: grade, modelUsed } = await generateStructuredJson({
            model: "gemini-4-neon",
            fallbackModel: "gemini-helium",
            systemInstruction: ESSAY_GRADER_SYSTEM_PROMPT,
            userInput,
            jsonSchema: ESSAY_GRADE_JSON_SCHEMA,
            zodSchema: GradeOutputSchema,
          });

          engine = "gemini";
          modelVersion = modelUsed;
          c1Score = grade.c1.score;
          c2Score = grade.c2.score;
          c3Score = grade.c3.score;
          c4Score = grade.c4.score;
          c5Score = grade.c5.score;
          totalScore = c1Score + c2Score + c3Score + c4Score + c5Score;
          gradePayload = { ...grade, model_version: modelUsed };
        } catch {
          // Fallback automático e silencioso para o motor determinístico local
          engine = "local";
        }
      }
    }

    if (engine === "local" || !gradePayload) {
      const auto = autoGradeEssay({
        text: safeText,
        themeTitle,
        supportingTexts: supportingTexts ?? undefined,
        lineCount: estimatedLines,
      });
      engine = "local";
      c1Score = auto.scores.c1;
      c2Score = auto.scores.c2;
      c3Score = auto.scores.c3;
      c4Score = auto.scores.c4;
      c5Score = auto.scores.c5;
      totalScore = auto.totalScore;
      gradePayload = mapAutoGradeToUnifiedGrade(auto);
    }

    const dbPayload = {
      user_id: user.id,
      simulation_id: simulationId ?? null,
      exam_year: examYear ?? null,
      theme_title: themeTitle,
      final_text: safeText,
      line_count: estimatedLines,
      status: "graded" as const,
      origin: origin ?? "studio",
      grader_engine: engine,
      evaluation_mode: engine === "gemini" ? ("ai" as const) : ("auto_local" as const),
      total_score: totalScore,
      c1_score: c1Score,
      c2_score: c2Score,
      c3_score: c3Score,
      c4_score: c4Score,
      c5_score: c5Score,
      ai_feedback_json: gradePayload,
    };

    let savedId = essayId ?? null;
    if (essayId) {
      const { error } = await supabase
        .from("essays")
        .update(dbPayload)
        .eq("id", essayId)
        .eq("user_id", user.id);
      if (error) throw error;
    } else {
      const { data: inserted, error } = await supabase
        .from("essays")
        .insert(dbPayload)
        .select("id")
        .single();
      if (error) throw error;
      savedId = inserted.id;
    }

    const writingProfile = await recalculateUserWritingProfile(
      supabase,
      user.id,
    ).catch(() => null);

    return NextResponse.json({
      aiAvailable: engine === "gemini",
      essayId: savedId,
      totalScore,
      engine,
      grade: gradePayload,
      writingProfile,
      modelVersion,
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível corrigir a redação agora." },
      { status: 500 },
    );
  }
}
