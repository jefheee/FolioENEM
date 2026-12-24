import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { generateStructuredJson } from "@/lib/ai/gemini";
import { checkAndRecordAiUsage } from "@/lib/ai/rate-limit";

const RequestSchema = z.object({
  questionId: z.string().uuid(),
}).strict();

const ExplanationSchema = z.object({
  raio_x: z.object({
    disciplina: z.string(),
    assunto: z.string(),
    habilidade_inep: z.string(),
    nivel_dificuldade: z.enum(["Fácil", "Médio", "Difícil"]),
  }),
  leitura_estrategica: z.string(),
  resolucao_passo_a_passo: z.string(),
  analise_distratores: z.object({
    A: z.string(),
    B: z.string(),
    C: z.string(),
    D: z.string(),
    E: z.string(),
  }),
  pilula_teoria: z.string(),
});

const EXPLANATION_JSON_SCHEMA = {
  type: "object",
  properties: {
    raio_x: {
      type: "object",
      properties: {
        disciplina: { type: "string" },
        assunto: { type: "string" },
        habilidade_inep: { type: "string" },
        nivel_dificuldade: { type: "string", enum: ["Fácil", "Médio", "Difícil"] },
      },
      required: ["disciplina", "assunto", "habilidade_inep", "nivel_dificuldade"],
    },
    leitura_estrategica: { type: "string" },
    resolucao_passo_a_passo: { type: "string" },
    analise_distratores: {
      type: "object",
      properties: {
        A: { type: "string" },
        B: { type: "string" },
        C: { type: "string" },
        D: { type: "string" },
        E: { type: "string" },
      },
      required: ["A", "B", "C", "D", "E"],
    },
    pilula_teoria: { type: "string" },
  },
  required: [
    "raio_x",
    "leitura_estrategica",
    "resolucao_passo_a_passo",
    "analise_distratores",
    "pilula_teoria",
  ],
};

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
    const parsedBody = RequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
    }

    const { questionId } = parsedBody.data;

    // 1. Verifica cache global no PostgreSQL primeiro (sem custo de API nem rate limit)
    const { data: cached } = await supabase
      .from("question_explanations_cache")
      .select("explanation_json, model_version")
      .eq("question_id", questionId)
      .maybeSingle();

    if (cached?.explanation_json) {
      return NextResponse.json({
        explanation: cached.explanation_json,
        modelVersion: cached.model_version,
        cached: true,
      });
    }

    // 2. Rate limit fail-closed antes de chamar Gemini
    const rate = await checkAndRecordAiUsage(user.id, "explain");
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Limite horário de explicações atingido. Tente novamente em alguns minutos." },
        { status: 429 },
      );
    }

    // 3. Busca questão oficial no banco
    const { data: q, error: qError } = await supabase
      .from("questions")
      .select("id, number, area, discipline, topic, context_md, statement_md, alternatives_json, correct_option, is_annulled")
      .eq("id", questionId)
      .single();

    if (qError || !q) {
      return NextResponse.json({ error: "Questão não encontrada." }, { status: 404 });
    }

    const altsText = Array.isArray(q.alternatives_json)
      ? q.alternatives_json
          .map((a: { letter: string; text: string }) => `${a.letter}) ${a.text}`)
          .join("\n")
      : "";

    const userInput = [
      `Área: ${q.area} | Disciplina: ${q.discipline} | Assunto: ${q.topic}`,
      `Questão ${q.number} | Gabarito oficial: ${q.is_annulled ? "ANULADA" : q.correct_option ?? "Indisponível"}`,
      `Texto-base:\n${q.context_md}`,
      `Comando:\n${q.statement_md}`,
      `Alternativas:\n${altsText}`,
    ].join("\n\n");

    const { data: explanation, modelUsed } = await generateStructuredJson({
      model: "gemini-helium",
      fallbackModel: "gemini-4-hydrogen",
      systemInstruction:
        "Você é um professor de cursinho pré-vestibular de altíssimo nível especialista no ENEM. Responda sempre em português claro, objetivo, sem enrolação, usando LaTeX ($...$ ou $$...$$) para fórmulas matemáticas/físicas/químicas quando necessário. Analise cada alternativa (A a E) explicando exatamente por que a correta está certa e qual o erro específico de cada distrator.",
      userInput,
      jsonSchema: EXPLANATION_JSON_SCHEMA,
      zodSchema: ExplanationSchema,
    });

    // 4. Salva no cache global (ON CONFLICT DO NOTHING)
    await supabase.from("question_explanations_cache").upsert(
      {
        question_id: questionId,
        explanation_json: explanation,
        model_version: modelUsed,
      },
      { onConflict: "question_id", ignoreDuplicates: true },
    );

    return NextResponse.json({
      explanation,
      modelVersion: modelUsed,
      cached: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro interno.";
    return NextResponse.json(
      { error: message.includes("GEMINI_API_KEY") ? message : "Não foi possível gerar a explicação agora." },
      { status: 500 },
    );
  }
}
