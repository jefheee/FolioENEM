import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { generateStructuredJson, isAiEnabled, sanitizeUserPromptInput } from "@/lib/ai/gemini";
import { checkAndRecordAiUsage } from "@/lib/ai/rate-limit";
import { ESSAY_GRADE_JSON_SCHEMA, ESSAY_GRADER_SYSTEM_PROMPT } from "@/lib/ai/essay-rubric";

const RequestSchema = z
  .object({
    essayId: z.string().uuid().optional(),
    simulationId: z.string().uuid().optional(),
    examYear: z.number().int().min(2009).max(2030).optional().nullable(),
    themeTitle: z.string().trim().min(3).max(400),
    text: z.string().trim().min(20).max(8000),
    lineCount: z.number().int().min(1).max(60),
  })
  .strict();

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

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!isAiEnabled()) {
      return NextResponse.json({
        aiAvailable: false,
        message:
          "Corretor IA opcional não configurado neste ambiente. Utilize a Autoavaliação Guiada (Cartilha INEP 2025) para corrigir e acompanhar sua redação sem IA.",
      });
    }

    const body = await request.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da redação inválidos." }, { status: 400 });
    }

    const rate = await checkAndRecordAiUsage(user.id, "grade_essay");
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Limite horário de correções de redação atingido." },
        { status: 429 },
      );
    }

    const { essayId, simulationId, examYear, themeTitle, text, lineCount } = parsed.data;
    const safeText = sanitizeUserPromptInput(text);

    const userInput = `Tema oficial / proposto: ${themeTitle}
Linhas estimadas na folha pautada: ${lineCount} (regra oficial: mínimo 8 linhas para não anular por texto insuficiente; máximo 30 linhas).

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

    const totalScore =
      grade.c1.score + grade.c2.score + grade.c3.score + grade.c4.score + grade.c5.score;

    const payload = {
      user_id: user.id,
      simulation_id: simulationId ?? null,
      exam_year: examYear ?? null,
      theme_title: themeTitle,
      final_text: safeText,
      line_count: lineCount,
      status: "graded" as const,
      evaluation_mode: "ai" as const,
      total_score: totalScore,
      c1_score: grade.c1.score,
      c2_score: grade.c2.score,
      c3_score: grade.c3.score,
      c4_score: grade.c4.score,
      c5_score: grade.c5.score,
      ai_feedback_json: { ...grade, model_version: modelUsed },
    };

    let savedId = essayId ?? null;
    if (essayId) {
      const { error } = await supabase
        .from("essays")
        .update(payload)
        .eq("id", essayId)
        .eq("user_id", user.id);
      if (error) throw error;
    } else {
      const { data: inserted, error } = await supabase
        .from("essays")
        .insert(payload)
        .select("id")
        .single();
      if (error) throw error;
      savedId = inserted.id;
    }

    return NextResponse.json({
      aiAvailable: true,
      essayId: savedId,
      totalScore,
      grade,
      modelVersion: modelUsed,
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível corrigir a redação agora." },
      { status: 500 },
    );
  }
}
