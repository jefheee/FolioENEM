export type AdmissionProgram = "sisu" | "prouni" | "fies" | "udesc";

export type ModalityCode =
  | "AC"
  | "L1"
  | "L2"
  | "L5"
  | "L6"
  | "L9"
  | "L10"
  | "L13"
  | "L14"
  | "PROUNI_100"
  | "PROUNI_50"
  | "UDESC_AC"
  | "UDESC_EP";

export type EnemScoreArea = "LC" | "CH" | "CN" | "MT" | "REDACAO";

export interface EnemScoreSet {
  lc: number;
  ch: number;
  cn: number;
  mt: number;
  essay: number;
}

export interface CutoffCourse {
  id: string;
  program: AdmissionProgram;
  edition_year: number;
  institution_sigla: string;
  institution_name: string;
  uf: string;
  city: string;
  campus: string | null;
  course_name: string;
  degree: "bacharelado" | "licenciatura" | "tecnologo";
  shift: string;
  modality_code: ModalityCode;
  modality_label: string;
  weight_lc: number;
  weight_ch: number;
  weight_cn: number;
  weight_mt: number;
  weight_essay: number;
  min_lc: number;
  min_ch: number;
  min_cn: number;
  min_mt: number;
  min_essay: number;
  cutoff_score: number;
  vacancies: number | null;
  source_url: string | null;
  updated_at: string;
}

export interface AdmissionPathway {
  id: string;
  slug: string;
  name: string;
  category: string;
  region: "BR" | "SC";
  uses_enem: boolean;
  eligibility_rules_json: unknown;
  calendar_events_json: unknown;
  required_docs_json: unknown;
  official_url: string;
  last_verified_at: string;
}

export interface MinimumViolation {
  area: EnemScoreArea;
  label: string;
  userScore: number;
  minRequired: number;
  deficit: number;
}

export type CourseClassification =
  | "acima_corte"
  | "na_disputa"
  | "abaixo_corte";

export interface RoiInsight {
  bestArea: EnemScoreArea;
  bestAreaLabel: string;
  bestWeight: number;
  totalWeight: number;
  gainPerTenRawPoints: number;
  rawPointsToCloseGap: number | null;
}

export interface CourseEvaluation {
  course: CutoffCourse;
  weightedScore: number;
  cutoffScore: number;
  delta: number;
  pointsNeeded: number;
  eliminatedByMinimum: boolean;
  minimumViolations: MinimumViolation[];
  classification: CourseClassification;
  roi: RoiInsight;
}

export interface QuotaProfile {
  publicSchool: boolean;
  incomePerCapitaSM: number;
  isPPIOrQuilombola: boolean;
  isPcD: boolean;
  livesInSC: boolean;
  hasDegree: boolean;
}

export interface QuotaEligibilityResult {
  eligibleModalities: ModalityCode[];
  universidadeGratuitaSC: boolean;
  transferenciaRetornoGraduado: boolean;
  fiesEligible: boolean;
  summaryNotes: string[];
}

export interface AlternativeRecommendation {
  evaluation: CourseEvaluation;
  affinityCluster: string;
  reason: string;
  matchScore: number;
}

type WeightKey = "weight_lc" | "weight_ch" | "weight_cn" | "weight_mt" | "weight_essay";
type MinKey = "min_lc" | "min_ch" | "min_cn" | "min_mt" | "min_essay";

const AREA_META: Record<
  EnemScoreArea,
  { label: string; scoreKey: keyof EnemScoreSet; weightKey: WeightKey; minKey: MinKey }
> = {
  LC: {
    label: "Linguagens e Códigos",
    scoreKey: "lc",
    weightKey: "weight_lc",
    minKey: "min_lc",
  },
  CH: {
    label: "Ciências Humanas",
    scoreKey: "ch",
    weightKey: "weight_ch",
    minKey: "min_ch",
  },
  CN: {
    label: "Ciências da Natureza",
    scoreKey: "cn",
    weightKey: "weight_cn",
    minKey: "min_cn",
  },
  MT: {
    label: "Matemática",
    scoreKey: "mt",
    weightKey: "weight_mt",
    minKey: "min_mt",
  },
  REDACAO: {
    label: "Redação",
    scoreKey: "essay",
    weightKey: "weight_essay",
    minKey: "min_essay",
  },
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes the exact weighted average for a course's ENEM weights.
 * Formula: (lc*w_lc + ch*w_ch + cn*w_cn + mt*w_mt + essay*w_essay) / sum(weights)
 */
export function computeWeightedAverage(
  scores: EnemScoreSet,
  course: Pick<
    CutoffCourse,
    "weight_lc" | "weight_ch" | "weight_cn" | "weight_mt" | "weight_essay"
  >,
): number {
  const totalWeight =
    course.weight_lc +
    course.weight_ch +
    course.weight_cn +
    course.weight_mt +
    course.weight_essay;

  if (totalWeight <= 0) {
    return round2(
      (scores.lc + scores.ch + scores.cn + scores.mt + scores.essay) / 5,
    );
  }

  const weightedSum =
    scores.lc * course.weight_lc +
    scores.ch * course.weight_ch +
    scores.cn * course.weight_cn +
    scores.mt * course.weight_mt +
    scores.essay * course.weight_essay;

  return round2(weightedSum / totalWeight);
}

/**
 * Checks per-area minimum score thresholds required by the institution.
 */
export function checkMinimumScores(
  scores: EnemScoreSet,
  course: Pick<
    CutoffCourse,
    "min_lc" | "min_ch" | "min_cn" | "min_mt" | "min_essay"
  >,
): MinimumViolation[] {
  const areas: EnemScoreArea[] = ["LC", "CH", "CN", "MT", "REDACAO"];
  const violations: MinimumViolation[] = [];

  for (const area of areas) {
    const meta = AREA_META[area];
    const minRequired = Number(course[meta.minKey] ?? 0);
    const userScore = scores[meta.scoreKey];

    if (minRequired > 0 && userScore < minRequired) {
      violations.push({
        area,
        label: meta.label,
        userScore: round2(userScore),
        minRequired: round2(minRequired),
        deficit: round2(minRequired - userScore),
      });
    }
  }

  return violations;
}

/**
 * Computes which ENEM area yields the highest marginal gain per raw point.
 */
export function computeRoiInsight(
  scores: EnemScoreSet,
  course: CutoffCourse,
  pointsNeeded: number,
): RoiInsight {
  const areas: EnemScoreArea[] = ["MT", "REDACAO", "CN", "LC", "CH"];
  const totalWeight =
    course.weight_lc +
    course.weight_ch +
    course.weight_cn +
    course.weight_mt +
    course.weight_essay;

  const safeTotalWeight = totalWeight > 0 ? totalWeight : 5;

  let bestArea: EnemScoreArea = "REDACAO";
  let bestWeight = -1;

  for (const area of areas) {
    const meta = AREA_META[area];
    const weight = Number(course[meta.weightKey] ?? 1);
    const currentScore = scores[meta.scoreKey];
    // Prefer highest weight; if tied, prefer area with more room to grow (< 1000)
    if (
      weight > bestWeight ||
      (weight === bestWeight &&
        currentScore < scores[AREA_META[bestArea].scoreKey])
    ) {
      bestWeight = weight;
      bestArea = area;
    }
  }

  const gainPerTenRawPoints = round2((bestWeight / safeTotalWeight) * 10);
  const rawPointsToCloseGap =
    pointsNeeded > 0 && bestWeight > 0
      ? round2((pointsNeeded * safeTotalWeight) / bestWeight)
      : null;

  return {
    bestArea,
    bestAreaLabel: AREA_META[bestArea].label,
    bestWeight,
    totalWeight: round2(safeTotalWeight),
    gainPerTenRawPoints,
    rawPointsToCloseGap,
  };
}

/**
 * Evaluates a user's score set against a single cutoff course row.
 */
export function evaluateCourse(
  scores: EnemScoreSet,
  course: CutoffCourse,
): CourseEvaluation {
  const weightedScore = computeWeightedAverage(scores, course);
  const cutoffScore = round2(Number(course.cutoff_score));
  const delta = round2(weightedScore - cutoffScore);
  const pointsNeeded = delta >= 0 ? 0 : round2(cutoffScore - weightedScore);

  const minimumViolations = checkMinimumScores(scores, course);
  const eliminatedByMinimum = minimumViolations.length > 0;

  let classification: CourseClassification;
  if (!eliminatedByMinimum && weightedScore >= cutoffScore) {
    classification = "acima_corte";
  } else if (!eliminatedByMinimum && weightedScore >= cutoffScore - 25) {
    classification = "na_disputa";
  } else {
    classification = "abaixo_corte";
  }

  const roi = computeRoiInsight(scores, course, pointsNeeded);

  return {
    course,
    weightedScore,
    cutoffScore,
    delta,
    pointsNeeded,
    eliminatedByMinimum,
    minimumViolations,
    classification,
    roi,
  };
}

/**
 * Determines eligible admission modalities and special pathways based on user profile.
 */
export function computeQuotaEligibility(
  profile: QuotaProfile,
): QuotaEligibilityResult {
  const eligible = new Set<ModalityCode>(["AC", "UDESC_AC"]);
  const summaryNotes: string[] = [];

  if (profile.publicSchool) {
    eligible.add("L5");
    eligible.add("UDESC_EP");

    if (profile.incomePerCapitaSM <= 1.5) {
      eligible.add("L1");
    }
    if (profile.incomePerCapitaSM <= 1.5 && profile.isPPIOrQuilombola) {
      eligible.add("L2");
    }
    if (profile.isPPIOrQuilombola) {
      eligible.add("L6");
    }
    if (profile.incomePerCapitaSM <= 1.5 && profile.isPcD) {
      eligible.add("L9");
    }
    if (
      profile.incomePerCapitaSM <= 1.5 &&
      profile.isPPIOrQuilombola &&
      profile.isPcD
    ) {
      eligible.add("L10");
    }
    if (profile.isPcD) {
      eligible.add("L13");
    }
    if (profile.isPPIOrQuilombola && profile.isPcD) {
      eligible.add("L14");
    }

    summaryNotes.push(
      "Escola pública habilita cotas L5/L6/L13/L14 no SiSU e UDESC_EP.",
    );
    if (profile.incomePerCapitaSM <= 1.5) {
      summaryNotes.push(
        "Renda até 1,5 SM (1 SM na Lei 14.723/2023) libera cotas L1/L2/L9/L10.",
      );
    }
  } else {
    summaryNotes.push(
      "Sem ensino médio integral em escola pública: elegível para Ampla Concorrência (AC / UDESC_AC).",
    );
  }

  if (!profile.hasDegree) {
    if (profile.incomePerCapitaSM <= 1.5) {
      eligible.add("PROUNI_100");
      summaryNotes.push("Renda até 1,5 SM sem diploma habilita ProUni 100%.");
    }
    if (profile.incomePerCapitaSM <= 3.0) {
      eligible.add("PROUNI_50");
      summaryNotes.push("Renda até 3 SM sem diploma habilita ProUni 50%.");
    }
  } else {
    summaryNotes.push(
      "Já possui graduação: ProUni, FIES e Universidade Gratuita não se aplicam; priorize SiSU (AC) ou Retorno de Graduado.",
    );
  }

  const universidadeGratuitaSC =
    profile.livesInSC && !profile.hasDegree && profile.incomePerCapitaSM <= 8;
  if (universidadeGratuitaSC) {
    summaryNotes.push(
      "Residência em SC sem graduação prévia: elegível a pleitear o programa Universidade Gratuita SC.",
    );
  }

  const fiesEligible = !profile.hasDegree && profile.incomePerCapitaSM <= 3.0;
  const transferenciaRetornoGraduado = profile.hasDegree;

  return {
    eligibleModalities: Array.from(eligible),
    universidadeGratuitaSC,
    transferenciaRetornoGraduado,
    fiesEligible,
    summaryNotes,
  };
}

interface AffinityCluster {
  id: string;
  label: string;
  keywords: string[];
  areas: EnemScoreArea[];
}

const AFFINITY_CLUSTERS: AffinityCluster[] = [
  {
    id: "tech_eng",
    label: "Tecnologia, Dados & Engenharias",
    keywords: [
      "computa",
      "software",
      "sistema",
      "dados",
      "engenharia",
      "matematica",
      "fisica",
      "estatistica",
      "tecnologia",
      "informatica",
      "automacao",
      "eletrica",
      "mecanica",
      "civil",
      "producao",
    ],
    areas: ["MT", "CN"],
  },
  {
    id: "health_bio",
    label: "Saúde & Ciências Biológicas",
    keywords: [
      "medicina",
      "biomedicina",
      "enfermagem",
      "farmacia",
      "odontologia",
      "nutricao",
      "fisioterapia",
      "biologia",
      "biologicas",
      "veterinaria",
      "fonoaudiologia",
    ],
    areas: ["CN", "REDACAO"],
  },
  {
    id: "human_mgmt",
    label: "Direito, Gestão & Humanidades",
    keywords: [
      "direito",
      "psicologia",
      "administracao",
      "economia",
      "contabeis",
      "design",
      "jornalismo",
      "arquitetura",
      "pedagogia",
      "historia",
      "letras",
      "relacoes",
      "publicidade",
    ],
    areas: ["LC", "CH", "REDACAO"],
  },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Deterministically identifies the user's top-2 strongest ENEM areas.
 */
export function getStrongestAreas(scores: EnemScoreSet): {
  area: EnemScoreArea;
  label: string;
  score: number;
}[] {
  const entries: { area: EnemScoreArea; label: string; score: number }[] = [
    { area: "LC", label: "Linguagens", score: scores.lc },
    { area: "CH", label: "Humanas", score: scores.ch },
    { area: "CN", label: "Natureza", score: scores.cn },
    { area: "MT", label: "Matemática", score: scores.mt },
    { area: "REDACAO", label: "Redação", score: scores.essay },
  ];
  return entries.sort((a, b) => b.score - a.score);
}

/**
 * Recommends alternative courses correlated with the user's strongest areas
 * where they already pass ('acima_corte') or are close ('na_disputa').
 */
export function recommendAlternativeCourses(
  scores: EnemScoreSet,
  courses: CutoffCourse[],
  eligibleModalities?: ModalityCode[],
  limit = 18,
): AlternativeRecommendation[] {
  const rankedAreas = getStrongestAreas(scores);
  const topTwo = new Set(rankedAreas.slice(0, 2).map((item) => item.area));
  const topOne = rankedAreas[0];
  const second = rankedAreas[1];

  const eligibleSet = eligibleModalities ? new Set(eligibleModalities) : null;
  const recommendations: AlternativeRecommendation[] = [];

  for (const course of courses) {
    if (eligibleSet && !eligibleSet.has(course.modality_code)) {
      continue;
    }

    const evaluation = evaluateCourse(scores, course);
    if (evaluation.classification === "abaixo_corte") {
      continue;
    }

    const normalizedName = normalizeText(course.course_name);
    let matchedCluster: AffinityCluster | null = null;
    let bestClusterOverlap = 0;

    for (const cluster of AFFINITY_CLUSTERS) {
      const keywordMatch = cluster.keywords.some((kw) =>
        normalizedName.includes(kw),
      );
      if (!keywordMatch) continue;

      const overlap = cluster.areas.filter((a) => topTwo.has(a)).length;
      if (overlap > bestClusterOverlap) {
        bestClusterOverlap = overlap;
        matchedCluster = cluster;
      }
    }

    // Also reward courses whose highest weight matches the user's strongest area
    const bestCourseArea = evaluation.roi.bestArea;
    const weightMatchesTopArea = topTwo.has(bestCourseArea);

    if (!matchedCluster && !weightMatchesTopArea) {
      continue;
    }

    const classificationBonus =
      evaluation.classification === "acima_corte" ? 40 : 15;
    const matchScore =
      bestClusterOverlap * 30 +
      (weightMatchesTopArea ? 25 : 0) +
      classificationBonus +
      Math.min(20, Math.max(-25, evaluation.delta));

    const clusterLabel = matchedCluster
      ? matchedCluster.label
      : "Afinidade por Peso na Média";

    const reason = matchedCluster
      ? `Alinhado às suas notas mais fortes (${topOne.label}: ${Math.round(topOne.score)} e ${second.label}: ${Math.round(second.score)})`
      : `Peso elevado em ${evaluation.roi.bestAreaLabel} (peso ${evaluation.roi.bestWeight}), uma das suas maiores notas`;

    recommendations.push({
      evaluation,
      affinityCluster: clusterLabel,
      reason,
      matchScore,
    });
  }

  return recommendations
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, limit);
}
