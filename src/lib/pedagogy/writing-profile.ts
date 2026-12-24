import type { SupabaseClient } from "@supabase/supabase-js";
import type { WritingProfile } from "@/lib/workspace/types";

type CompetencyKey = "c1" | "c2" | "c3" | "c4" | "c5";

export interface WritingProfileEssayInput {
  total_score?: number | null;
  c1_score?: number | null;
  c2_score?: number | null;
  c3_score?: number | null;
  c4_score?: number | null;
  c5_score?: number | null;
  final_text?: string | null;
  draft_text?: string | null;
  ai_feedback_json?: Record<string, unknown> | null;
  created_at?: string;
}

const COMPETENCY_META: Record<
  CompetencyKey,
  {
    label: string;
    keepMessage: string;
    fixMessage: string;
    tip: string;
  }
> = {
  c1: {
    label: "C1 · Norma Culta",
    keepMessage:
      "Bom domínio da norma padrão, com estrutura sintática clara e poucos desvios.",
    fixMessage:
      "Revisar vírgulas, crase, concordância verbal e evitar períodos muito longos.",
    tip: "Leia cada parágrafo de trás para frente na revisão final para caçar desvios de pontuação e concordância.",
  },
  c2: {
    label: "C2 · Tema e Repertório",
    keepMessage:
      "Boa compreensão do recorte temático com repertório sociocultural pertinente.",
    fixMessage:
      "Ancorar todas as palavras-chave do tema desde a tese e usar repertório legitimado produtivamente.",
    tip: "Conecte o repertório diretamente à tese com uma frase de transição explícita ('Sob essa ótica...').",
  },
  c3: {
    label: "C3 · Projeto de Texto",
    keepMessage:
      "Projeto de texto estratégico, com tese clara e desenvolvimento consistente dos argumentos.",
    fixMessage:
      "Aprofundar relações de causa e consequência nos parágrafos D1 e D2 sem deixar lacunas.",
    tip: "Garanta que cada desenvolvimento retome um dos dois argumentos anunciados na introdução.",
  },
  c4: {
    label: "C4 · Coesão Textual",
    keepMessage:
      "Articulação expressiva entre parágrafos e períodos com operadores argumentativos variados.",
    fixMessage:
      "Diversificar conectivos interparágrafos e evitar repetição mecânica dos mesmos operadores.",
    tip: "Inicie D1, D2 e Conclusão com operadores argumentativos distintos (ex.: 'Em primeira análise', 'Ademais', 'Portanto').",
  },
  c5: {
    label: "C5 · Proposta de Intervenção",
    keepMessage:
      "Proposta de intervenção completa com os 5 elementos válidos (Agente, Ação, Meio/Modo, Efeito e Detalhamento).",
    fixMessage:
      "Incluir explicitamente os 5 elementos na conclusão, com detalhamento claro de pelo menos um deles.",
    tip: "Use o checklist mental na conclusão: Quem faz + O que faz + Por meio de quê + Para quê + Detalhamento entre travessões.",
  },
};

const TRACKED_CONNECTIVES = [
  "portanto",
  "além disso",
  "ademais",
  "outrossim",
  "entretanto",
  "todavia",
  "contudo",
  "no entanto",
  "dessa forma",
  "desse modo",
  "nesse sentido",
  "sob essa ótica",
  "primeiramente",
  "em primeiro lugar",
  "por conseguinte",
  "diante disso",
  "em suma",
  "assim",
  "logo",
];

function extractRepeatedConnectives(
  essays: WritingProfileEssayInput[],
): Array<{ term: string; count: number }> {
  const counts = new Map<string, number>();

  for (const essay of essays) {
    const rawText = (essay.final_text || essay.draft_text || "").toLowerCase();
    if (rawText) {
      for (const term of TRACKED_CONNECTIVES) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(`\\b${escaped}\\b`, "gi");
        const matches = rawText.match(regex);
        if (matches && matches.length > 0) {
          counts.set(term, (counts.get(term) ?? 0) + matches.length);
        }
      }
    }

    const feedback = essay.ai_feedback_json;
    if (feedback && Array.isArray(feedback.repeated_connectives)) {
      for (const item of feedback.repeated_connectives) {
        if (
          item &&
          typeof item === "object" &&
          "term" in item &&
          typeof item.term === "string"
        ) {
          const term = item.term.trim().toLowerCase();
          const c =
            "count" in item && typeof item.count === "number" ? item.count : 2;
          if (term) {
            counts.set(term, Math.max(counts.get(term) ?? 0, c));
          }
        }
      }
    }
  }

  return Array.from(counts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term, count]) => ({ term, count }));
}

function roundToScore(value: number): number {
  return Math.round(value);
}

/**
 * Calcula o perfil consolidado de escrita (DNA de Escrita) a partir das redações corrigidas.
 * Funciona 100% deterministicamente sem IA.
 */
export function computeWritingProfile(
  essays: WritingProfileEssayInput[],
): WritingProfile | null {
  const graded = essays.filter((e) => {
    const hasCompetencies =
      e.c1_score != null ||
      e.c2_score != null ||
      e.c3_score != null ||
      e.c4_score != null ||
      e.c5_score != null;
    return e.total_score != null || hasCompetencies;
  });

  if (graded.length === 0) return null;

  const keys: CompetencyKey[] = ["c1", "c2", "c3", "c4", "c5"];
  const averages: Record<CompetencyKey, number> = {
    c1: 0,
    c2: 0,
    c3: 0,
    c4: 0,
    c5: 0,
  };

  for (const key of keys) {
    const field = `${key}_score` as const;
    const vals = graded
      .map((e) => e[field])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

    if (vals.length > 0) {
      averages[key] = roundToScore(
        vals.reduce((sum, n) => sum + n, 0) / vals.length,
      );
    } else {
      // Fallback proporcional caso haja apenas total_score
      const totals = graded
        .map((e) => e.total_score)
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const avgTot =
        totals.length > 0
          ? totals.reduce((sum, n) => sum + n, 0) / totals.length
          : 600;
      averages[key] = roundToScore(avgTot / 5);
    }
  }

  const totalVals = graded
    .map((e) =>
      e.total_score != null
        ? e.total_score
        : (e.c1_score ?? 0) +
          (e.c2_score ?? 0) +
          (e.c3_score ?? 0) +
          (e.c4_score ?? 0) +
          (e.c5_score ?? 0),
    )
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

  const avgTotal =
    totalVals.length > 0
      ? roundToScore(totalVals.reduce((s, n) => s + n, 0) / totalVals.length)
      : averages.c1 + averages.c2 + averages.c3 + averages.c4 + averages.c5;

  const ranked = [...keys].sort((a, b) => averages[b] - averages[a]);
  const strongestKey = ranked[0];
  const weakestKey = ranked[ranked.length - 1];

  const keepDoing: string[] = [];
  const fixFirst: string[] = [];
  const personalizedTips: string[] = [];

  for (const key of ranked) {
    if (averages[key] >= 160 && keepDoing.length < 3) {
      keepDoing.push(`${COMPETENCY_META[key].label}: ${COMPETENCY_META[key].keepMessage}`);
    }
  }
  if (keepDoing.length === 0) {
    keepDoing.push(
      `Ponto mais sólido em ${COMPETENCY_META[strongestKey].label} (${averages[strongestKey]} pts). Preserve essa consistência enquanto evolui as demais.`,
    );
  }

  for (const key of [...ranked].reverse()) {
    if ((averages[key] <= 140 || key === weakestKey) && fixFirst.length < 3) {
      fixFirst.push(`${COMPETENCY_META[key].label} (${averages[key]} pts): ${COMPETENCY_META[key].fixMessage}`);
      personalizedTips.push(COMPETENCY_META[key].tip);
    }
  }

  // Extrai priority_next_steps do feedback mais recente se houver
  const latestFeedback = graded[0]?.ai_feedback_json;
  if (latestFeedback && Array.isArray(latestFeedback.priority_next_steps)) {
    for (const step of latestFeedback.priority_next_steps) {
      if (typeof step === "string" && step.trim() && personalizedTips.length < 4) {
        if (!personalizedTips.includes(step.trim())) {
          personalizedTips.push(step.trim());
        }
      }
    }
  }

  const repeatedConnectives = extractRepeatedConnectives(graded);
  if (repeatedConnectives.length > 0 && personalizedTips.length < 5) {
    const topTerm = repeatedConnectives[0];
    personalizedTips.push(
      `Você repetiu "${topTerm.term}" ${topTerm.count}x nas últimas redações. Substitua parte das ocorrências por sinônimos coesivos.`,
    );
  }

  return {
    essayCount: graded.length,
    avgTotal,
    averages,
    strongest: {
      key: strongestKey,
      label: COMPETENCY_META[strongestKey].label,
      score: averages[strongestKey],
    },
    weakest: {
      key: weakestKey,
      label: COMPETENCY_META[weakestKey].label,
      score: averages[weakestKey],
    },
    keepDoing,
    fixFirst,
    repeatedConnectives,
    personalizedTips,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Lê as redações corrigidas do usuário em `public.essays`, recalcula o DNA de Escrita
 * e persiste em `public.profiles.writing_profile_json`.
 */
export async function recalculateUserWritingProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<WritingProfile | null> {
  const { data: essays, error } = await supabase
    .from("essays")
    .select(
      "total_score, c1_score, c2_score, c3_score, c4_score, c5_score, final_text, draft_text, ai_feedback_json, created_at",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return null;
  }

  const profile = computeWritingProfile((essays ?? []) as WritingProfileEssayInput[]);

  await supabase
    .from("profiles")
    .update({ writing_profile_json: profile })
    .eq("id", userId);

  return profile;
}
