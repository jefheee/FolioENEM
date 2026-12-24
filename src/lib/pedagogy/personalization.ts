import { computePriorityRadar, type PriorityRadarItem } from "@/lib/pedagogy/mastery";
import { AREA_LABELS, type EnemArea } from "@/lib/pedagogy/taxonomy";

export type SelfAssessmentLevel = "iniciante" | "intermediario" | "avancado";

export type SelfAssessmentMap = Partial<
  Record<"LC" | "CH" | "CN" | "MT" | "REDACAO", SelfAssessmentLevel>
>;

export interface ExamHistoryRow {
  id: string;
  user_id: string;
  year: number;
  registration_number: string | null;
  language_choice: "ingles" | "espanhol" | null;
  lc_score: number | null;
  ch_score: number | null;
  cn_score: number | null;
  mt_score: number | null;
  essay_score: number | null;
  c1_score: number | null;
  c2_score: number | null;
  c3_score: number | null;
  c4_score: number | null;
  c5_score: number | null;
  essay_transcription: string | null;
  redacao_image_path: string | null;
  boletim_file_path: string | null;
  vista_pedagogica_file_path: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfilePersonalization {
  onboarding_completed?: boolean | null;
  has_previous_enem?: boolean | null;
  target_course?: string | null;
  target_score_lc?: number | null;
  target_score_ch?: number | null;
  target_score_cn?: number | null;
  target_score_mt?: number | null;
  target_score_essay?: number | null;
  weekly_study_hours?: number | null;
  preferred_language?: "ingles" | "espanhol" | null;
  self_assessment_json?: SelfAssessmentMap | null;
}

export interface AreaRecommendation {
  area: "LC" | "CH" | "CN" | "MT";
  label: string;
  baselineScore: number | null;
  targetScore: number | null;
  gapToTarget: number | null;
  folioAccuracyPct: number | null;
  answeredCount: number;
  priorityWeight: number;
  reason: string;
}

export interface EssayCompetencyAlert {
  key: "c1" | "c2" | "c3" | "c4" | "c5";
  label: string;
  score: number;
  status: "critico" | "atencao" | "bom";
}

export interface PersonalizationSummary {
  source: "historico" | "diagnostico" | "autoavaliacao" | "padrao";
  latestHistory: ExamHistoryRow | null;
  areaRecommendations: AreaRecommendation[];
  essayAlerts: EssayCompetencyAlert[];
  weeklyFocusHeadline: string;
  priorityBoostByArea: Record<"LC" | "CH" | "CN" | "MT", number>;
}

export interface AreaAnswerStatsInput {
  answered: number;
  correct?: number;
  accuracyPct?: number | null;
}

export interface EssayCompetencySnapshot {
  c1_score?: number | null;
  c2_score?: number | null;
  c3_score?: number | null;
  c4_score?: number | null;
  c5_score?: number | null;
}

export interface ComputePersonalizationInput {
  profile?: ProfilePersonalization | null;
  history?: ExamHistoryRow[] | null;
  areaStats?: Partial<Record<EnemArea, AreaAnswerStatsInput>> | null;
  recentEssays?: EssayCompetencySnapshot[] | null;
  hasCompletedDiagnostic?: boolean;
}

const AREAS: EnemArea[] = ["LC", "CH", "CN", "MT"];

const SELF_ASSESSMENT_WEIGHT: Record<SelfAssessmentLevel, number> = {
  iniciante: 1.35,
  intermediario: 1.1,
  avancado: 0.85,
};

const COMP_LABELS: Record<EssayCompetencyAlert["key"], string> = {
  c1: "C1 · Norma Culta",
  c2: "C2 · Tema e Repertório",
  c3: "C3 · Projeto e Argumentação",
  c4: "C4 · Coesão",
  c5: "C5 · Proposta de Intervenção",
};

function toNullableNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function getHistoryAreaScore(row: ExamHistoryRow | null, area: EnemArea): number | null {
  if (!row) return null;
  switch (area) {
    case "LC":
      return toNullableNumber(row.lc_score);
    case "CH":
      return toNullableNumber(row.ch_score);
    case "CN":
      return toNullableNumber(row.cn_score);
    case "MT":
      return toNullableNumber(row.mt_score);
  }
}

function getProfileTargetScore(
  profile: ProfilePersonalization | null | undefined,
  area: EnemArea,
): number | null {
  if (!profile) return null;
  switch (area) {
    case "LC":
      return toNullableNumber(profile.target_score_lc);
    case "CH":
      return toNullableNumber(profile.target_score_ch);
    case "CN":
      return toNullableNumber(profile.target_score_cn);
    case "MT":
      return toNullableNumber(profile.target_score_mt);
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function computePersonalizationSummary(
  input: ComputePersonalizationInput,
): PersonalizationSummary {
  const { profile, history, areaStats, recentEssays, hasCompletedDiagnostic } = input;

  const sortedHistory = [...(history ?? [])].sort((a, b) => b.year - a.year);
  const latestHistory = sortedHistory[0] ?? null;

  const hasHistoryScores = Boolean(
    latestHistory &&
      (toNullableNumber(latestHistory.lc_score) !== null ||
        toNullableNumber(latestHistory.ch_score) !== null ||
        toNullableNumber(latestHistory.cn_score) !== null ||
        toNullableNumber(latestHistory.mt_score) !== null ||
        toNullableNumber(latestHistory.essay_score) !== null),
  );

  const rawSelfMap =
    profile?.self_assessment_json && typeof profile.self_assessment_json === "object"
      ? (profile.self_assessment_json as Record<string, SelfAssessmentLevel | undefined>)
      : {};
  const selfMap: SelfAssessmentMap = {
    LC: rawSelfMap.LC ?? rawSelfMap.lc,
    CH: rawSelfMap.CH ?? rawSelfMap.ch,
    CN: rawSelfMap.CN ?? rawSelfMap.cn,
    MT: rawSelfMap.MT ?? rawSelfMap.mt,
    REDACAO: rawSelfMap.REDACAO ?? rawSelfMap.redacao,
  };
  const hasSelfAssessment = Object.values(selfMap).some(Boolean);

  let source: PersonalizationSummary["source"] = "padrao";
  if (hasHistoryScores) {
    source = "historico";
  } else if (hasCompletedDiagnostic) {
    source = "diagnostico";
  } else if (hasSelfAssessment) {
    source = "autoavaliacao";
  }

  const priorityBoostByArea: Record<EnemArea, number> = {
    LC: 1,
    CH: 1,
    CN: 1,
    MT: 1,
  };

  const areaRecommendations: AreaRecommendation[] = AREAS.map((area) => {
    const label = AREA_LABELS[area].name;
    const baselineScore = getHistoryAreaScore(latestHistory, area);
    const targetScore = getProfileTargetScore(profile, area);
    const gapToTarget =
      baselineScore !== null && targetScore !== null
        ? Math.round((targetScore - baselineScore) * 10) / 10
        : null;

    const stats = areaStats?.[area];
    const answeredCount = stats?.answered ?? 0;
    let folioAccuracyPct: number | null = null;
    if (stats) {
      if (stats.accuracyPct !== undefined && stats.accuracyPct !== null) {
        folioAccuracyPct = Math.round(stats.accuracyPct);
      } else if (answeredCount > 0 && stats.correct !== undefined) {
        folioAccuracyPct = Math.round((stats.correct / answeredCount) * 100);
      }
    }

    let weight = 1.0;
    const reasons: string[] = [];

    if (baselineScore !== null) {
      if (gapToTarget !== null && gapToTarget > 0) {
        weight += Math.min(0.42, gapToTarget / 260);
        reasons.push(
          `faltam ${Math.round(gapToTarget)} pts para sua meta (${Math.round(targetScore!)})`,
        );
      } else if (gapToTarget !== null && gapToTarget <= 0) {
        weight -= 0.1;
        reasons.push(`meta já alcançada no ENEM ${latestHistory!.year}`);
      }

      if (baselineScore < 550) {
        weight += 0.25;
        reasons.push(`nota base ${baselineScore.toFixed(1)} abaixo de 550`);
      } else if (baselineScore < 650) {
        weight += 0.12;
        if (reasons.length === 0) {
          reasons.push(`nota base ${baselineScore.toFixed(1)} com boa margem de ganho na TRI`);
        }
      } else if (baselineScore >= 750 && (gapToTarget === null || gapToTarget <= 30)) {
        weight -= 0.08;
        if (reasons.length === 0) {
          reasons.push(`base forte (${baselineScore.toFixed(1)}) — foco em manutenção`);
        }
      }
    } else if (selfMap[area]) {
      const level = selfMap[area]!;
      weight = SELF_ASSESSMENT_WEIGHT[level];
      const levelPt =
        level === "iniciante"
          ? "nível iniciante na autoavaliação"
          : level === "intermediario"
            ? "nível intermediário na autoavaliação"
            : "nível avançado na autoavaliação";
      reasons.push(levelPt);
    }

    if (folioAccuracyPct !== null && answeredCount >= 3) {
      if (folioAccuracyPct < 50) {
        weight += 0.18;
        reasons.push(`${folioAccuracyPct}% de acerto recente no Fólio`);
      } else if (folioAccuracyPct < 70) {
        weight += 0.07;
        if (reasons.length === 0) {
          reasons.push(`${folioAccuracyPct}% de acerto recente (${answeredCount} questões)`);
        }
      } else if (folioAccuracyPct >= 85) {
        weight -= 0.1;
        if (reasons.length === 0) {
          reasons.push(`alto aproveitamento recente (${folioAccuracyPct}%)`);
        }
      }
    }

    const priorityWeight = Number(clamp(weight, 0.75, 1.65).toFixed(2));
    priorityBoostByArea[area] = priorityWeight;

    const reason =
      reasons.length > 0
        ? reasons.join(" · ")
        : answeredCount > 0
          ? `${answeredCount} questão(ões) praticada(s) no Fólio`
          : "Sem histórico ainda — faça questões ou o simulado diagnóstico para calibrar";

    return {
      area,
      label,
      baselineScore,
      targetScore,
      gapToTarget,
      folioAccuracyPct,
      answeredCount,
      priorityWeight,
      reason,
    };
  });

  areaRecommendations.sort((a, b) => b.priorityWeight - a.priorityWeight);

  // Alertas de competências C1–C5 (prioriza Vista Pedagógica do histórico mais recente; fallback para redação recente no Fólio)
  const historyHasComps = Boolean(
    latestHistory &&
      (latestHistory.c1_score !== null ||
        latestHistory.c2_score !== null ||
        latestHistory.c3_score !== null ||
        latestHistory.c4_score !== null ||
        latestHistory.c5_score !== null),
  );

  const compSource: EssayCompetencySnapshot | null = historyHasComps
    ? latestHistory
    : (recentEssays?.find(
        (e) =>
          e.c1_score != null ||
          e.c2_score != null ||
          e.c3_score != null ||
          e.c4_score != null ||
          e.c5_score != null,
      ) ?? null);

  const essayAlerts: EssayCompetencyAlert[] = [];
  if (compSource) {
    const entries: Array<[EssayCompetencyAlert["key"], number | null]> = [
      ["c1", toNullableNumber(compSource.c1_score)],
      ["c2", toNullableNumber(compSource.c2_score)],
      ["c3", toNullableNumber(compSource.c3_score)],
      ["c4", toNullableNumber(compSource.c4_score)],
      ["c5", toNullableNumber(compSource.c5_score)],
    ];

    for (const [key, score] of entries) {
      if (score === null) continue;
      const status: EssayCompetencyAlert["status"] =
        score < 120 ? "critico" : score < 160 ? "atencao" : "bom";
      essayAlerts.push({
        key,
        label: COMP_LABELS[key],
        score: Math.round(score),
        status,
      });
    }
    essayAlerts.sort((a, b) => a.score - b.score);
  }

  const topArea = areaRecommendations[0];
  const weakEssayComps = essayAlerts.filter((a) => a.status !== "bom");
  const weeklyHours = toNullableNumber(profile?.weekly_study_hours);

  let weeklyFocusHeadline: string;
  if (source === "historico" && topArea) {
    const compHint =
      weakEssayComps.length > 0
        ? ` e reforçar ${weakEssayComps[0].key.toUpperCase()} na redação (${weakEssayComps[0].score}/200)`
        : "";
    weeklyFocusHeadline = `Prioridade da semana: ${topArea.label} (${topArea.reason})${compHint}.`;
  } else if (source === "diagnostico" && topArea) {
    weeklyFocusHeadline = `Com base no seu diagnóstico, concentre energia em ${topArea.label} (${topArea.reason}).`;
  } else if (source === "autoavaliacao" && topArea) {
    const hoursPart = weeklyHours ? ` nas suas ${weeklyHours}h semanais` : "";
    weeklyFocusHeadline = `Comece reforçando ${topArea.label}${hoursPart} (${topArea.reason}).`;
  } else {
    weeklyFocusHeadline =
      "Cadastre seu histórico do ENEM ou faça o Mini-Simulado Diagnóstico para personalizar suas prioridades.";
  }

  return {
    source,
    latestHistory,
    areaRecommendations,
    essayAlerts,
    weeklyFocusHeadline,
    priorityBoostByArea,
  };
}

/**
 * Integra o Radar de Prioridades base (`computePriorityRadar`) com os pesos dinâmicos por área
 * vindos do histórico do participante, simulado diagnóstico ou autoavaliação.
 */
export function computeDynamicPriorityRadar(
  rows: Array<{
    area: string;
    discipline: string;
    topic: string;
    incidenceWeight: number;
    answered: number;
    accuracyPct: number;
  }>,
  boostByArea?: Partial<Record<"LC" | "CH" | "CN" | "MT", number>>,
): PriorityRadarItem[] {
  const base = computePriorityRadar(rows);
  if (!boostByArea) return base;

  return base
    .map((item) => {
      const boost = boostByArea[item.area as EnemArea] ?? 1;
      return {
        ...item,
        priorityScore: Number((item.priorityScore * boost).toFixed(2)),
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);
}
