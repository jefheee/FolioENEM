"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FileCheck2,
  Filter,
  GraduationCap,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  computeQuotaEligibility,
  evaluateCourse,
  getStrongestAreas,
  recommendAlternativeCourses,
  type AdmissionPathway,
  type AdmissionProgram,
  type CourseClassification,
  type CourseEvaluation,
  type CutoffCourse,
  type EnemScoreSet,
  type QuotaProfile,
} from "@/lib/admission/calculator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export interface OfficialExamScoreOption {
  id: string;
  year: number;
  lc: number;
  ch: number;
  cn: number;
  mt: number;
  essay: number;
}

export interface SimulationScoreOption {
  id: string;
  mode: string;
  estimatedTriScore: number | null;
  finishedAt: string | null;
  examTitle: string;
}

export interface GradedEssayOption {
  id: string;
  theme: string;
  totalScore: number;
  createdAt: string;
}

interface AdmissionWorkspaceProps {
  courses: CutoffCourse[];
  pathways: AdmissionPathway[];
  officialHistory: OfficialExamScoreOption[];
  simulations: SimulationScoreOption[];
  gradedEssays: GradedEssayOption[];
  targetCourse: string | null;
  targetUf?: string | null;
  initialQuotaProfile?: {
    escolaPublica?: boolean;
    baixaRenda?: boolean;
    ppi?: boolean;
    pcd?: boolean;
    scResident?: boolean;
  } | null;
}

type ScoreSource = "oficial" | "simulados" | "livre";

const DEFAULT_FREE_SCORES: EnemScoreSet = {
  lc: 640,
  ch: 660,
  cn: 630,
  mt: 690,
  essay: 780,
};

const PROGRAM_LABELS: Record<AdmissionProgram, string> = {
  sisu: "SiSU",
  prouni: "ProUni",
  fies: "FIES",
  udesc: "UDESC",
};

const CLASSIFICATION_ORDER: Record<CourseClassification, number> = {
  acima_corte: 0,
  na_disputa: 1,
  abaixo_corte: 2,
};

function formatScore(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("pt-BR");
}

function parseJsonList(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const record = item as Record<string, unknown>;
          const title =
            record.title ?? record.label ?? record.event ?? record.rule ?? record.name;
          const detail =
            record.date ?? record.window ?? record.period ?? record.description ?? record.detail;
          if (title && detail) return `${String(title)}: ${String(detail)}`;
          if (title) return String(title);
          return JSON.stringify(item);
        }
        return String(item);
      })
      .filter(Boolean);
  }
  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(
      ([k, v]) => `${k}: ${String(v)}`,
    );
  }
  return [String(raw)];
}

export function AdmissionWorkspace({
  courses,
  pathways,
  officialHistory,
  simulations,
  gradedEssays,
  targetCourse,
  targetUf,
  initialQuotaProfile,
}: AdmissionWorkspaceProps) {
  const validSims = useMemo(
    () => simulations.filter((s) => s.estimatedTriScore !== null),
    [simulations],
  );

  const initialSource: ScoreSource =
    officialHistory.length > 0
      ? "oficial"
      : validSims.length > 0
        ? "simulados"
        : "livre";

  const [scoreSource, setScoreSource] = useState<ScoreSource>(initialSource);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string>(
    officialHistory[0]?.id ?? "",
  );
  const [selectedSimId, setSelectedSimId] = useState<string>(
    validSims[0]?.id ?? "",
  );
  const [selectedEssayId, setSelectedEssayId] = useState<string>(
    gradedEssays[0]?.id ?? "",
  );
  const [freeScores, setFreeScores] = useState<EnemScoreSet>(
    officialHistory[0]
      ? {
          lc: officialHistory[0].lc,
          ch: officialHistory[0].ch,
          cn: officialHistory[0].cn,
          mt: officialHistory[0].mt,
          essay: officialHistory[0].essay,
        }
      : DEFAULT_FREE_SCORES,
  );

  // Quota & Profile Assistant state
  const [quotaPanelOpen, setQuotaPanelOpen] = useState(false);
  const [quotaProfile, setQuotaProfile] = useState<QuotaProfile>({
    publicSchool: initialQuotaProfile?.escolaPublica ?? false,
    incomePerCapitaSM: initialQuotaProfile?.baixaRenda ? 0.8 : 3.5,
    isPPIOrQuilombola: initialQuotaProfile?.ppi ?? false,
    isPcD: initialQuotaProfile?.pcd ?? false,
    livesInSC: initialQuotaProfile?.scResident ?? (targetUf ? targetUf === "SC" : true),
    hasDegree: false,
  });

  // Tab 1 filters
  const [ufFilter, setUfFilter] = useState<string>(targetUf || "ALL");
  const [programFilter, setProgramFilter] = useState<string>("ALL");
  const [shiftFilter, setShiftFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyEligible, setOnlyEligible] = useState<boolean>(true);

  // Tab 3 filters
  const [pathwayRegionFilter, setPathwayRegionFilter] = useState<
    "ALL" | "SC" | "BR"
  >("ALL");

  const activeScores = useMemo<EnemScoreSet>(() => {
    if (scoreSource === "oficial") {
      const found =
        officialHistory.find((h) => h.id === selectedHistoryId) ??
        officialHistory[0];
      if (found) {
        return {
          lc: found.lc,
          ch: found.ch,
          cn: found.cn,
          mt: found.mt,
          essay: found.essay,
        };
      }
    }

    if (scoreSource === "simulados") {
      const sim =
        validSims.find((s) => s.id === selectedSimId) ?? validSims[0];
      const essay =
        gradedEssays.find((e) => e.id === selectedEssayId) ?? gradedEssays[0];
      const baseTri = sim?.estimatedTriScore ?? 600;
      const essayScore = essay?.totalScore ?? 720;
      return {
        lc: baseTri,
        ch: baseTri,
        cn: baseTri,
        mt: baseTri,
        essay: essayScore,
      };
    }

    return freeScores;
  }, [
    scoreSource,
    officialHistory,
    selectedHistoryId,
    validSims,
    selectedSimId,
    gradedEssays,
    selectedEssayId,
    freeScores,
  ]);

  const simpleAverage = useMemo(() => {
    const sum =
      activeScores.lc +
      activeScores.ch +
      activeScores.cn +
      activeScores.mt +
      activeScores.essay;
    return Math.round((sum / 5) * 100) / 100;
  }, [activeScores]);

  const quotaEligibility = useMemo(
    () => computeQuotaEligibility(quotaProfile),
    [quotaProfile],
  );

  const eligibleSet = useMemo(
    () => new Set(quotaEligibility.eligibleModalities),
    [quotaEligibility.eligibleModalities],
  );

  const distinctUfs = useMemo(
    () => Array.from(new Set(courses.map((c) => c.uf))).sort(),
    [courses],
  );

  const distinctShifts = useMemo(
    () => Array.from(new Set(courses.map((c) => c.shift))).sort(),
    [courses],
  );

  const evaluatedCourses = useMemo<CourseEvaluation[]>(() => {
    return courses.map((course) => evaluateCourse(activeScores, course));
  }, [courses, activeScores]);

  const filteredEvaluations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return evaluatedCourses
      .filter((ev) => {
        const c = ev.course;
        if (onlyEligible && !eligibleSet.has(c.modality_code)) return false;
        if (ufFilter !== "ALL" && c.uf !== ufFilter) return false;
        if (programFilter !== "ALL" && c.program !== programFilter) return false;
        if (shiftFilter !== "ALL" && c.shift !== shiftFilter) return false;
        if (statusFilter !== "ALL" && ev.classification !== statusFilter)
          return false;
        if (q) {
          const hay =
            `${c.course_name} ${c.institution_sigla} ${c.institution_name} ${c.city} ${c.modality_label}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const orderDiff =
          CLASSIFICATION_ORDER[a.classification] -
          CLASSIFICATION_ORDER[b.classification];
        if (orderDiff !== 0) return orderDiff;
        return b.delta - a.delta;
      });
  }, [
    evaluatedCourses,
    onlyEligible,
    eligibleSet,
    ufFilter,
    programFilter,
    shiftFilter,
    statusFilter,
    searchQuery,
  ]);

  const kpiCounts = useMemo(() => {
    const base = onlyEligible
      ? evaluatedCourses.filter((ev) => eligibleSet.has(ev.course.modality_code))
      : evaluatedCourses;

    let above = 0;
    let close = 0;
    let below = 0;
    for (const ev of base) {
      if (ev.classification === "acima_corte") above += 1;
      else if (ev.classification === "na_disputa") close += 1;
      else below += 1;
    }
    return { total: base.length, above, close, below };
  }, [evaluatedCourses, onlyEligible, eligibleSet]);

  const strongestAreas = useMemo(
    () => getStrongestAreas(activeScores),
    [activeScores],
  );

  const alternativeRecommendations = useMemo(
    () =>
      recommendAlternativeCourses(
        activeScores,
        courses,
        onlyEligible ? quotaEligibility.eligibleModalities : undefined,
        24,
      ),
    [activeScores, courses, onlyEligible, quotaEligibility.eligibleModalities],
  );

  const filteredPathways = useMemo(() => {
    if (pathwayRegionFilter === "ALL") return pathways;
    return pathways.filter((p) => p.region === pathwayRegionFilter);
  }, [pathways, pathwayRegionFilter]);

  function handleSliderChange(key: keyof EnemScoreSet, val: number) {
    const clamped = Math.max(0, Math.min(1000, Math.round(val)));
    setScoreSource("livre");
    setFreeScores((prev) => ({ ...prev, [key]: clamped }));
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Simulador de Ingresso &amp; Cortes Oficiais
          </p>
          <h1 className="font-serif text-3xl font-medium tracking-tight">
            Onde sua nota passa agora
          </h1>
          <p className="text-sm text-muted-foreground">
            Cálculo exato com pesos por área, notas mínimas eliminatórias, cotas
            e rotas de ingresso no Brasil e em Santa Catarina.
          </p>
        </div>

        {targetCourse && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSearchQuery(targetCourse)}
            className="shrink-0 self-start sm:self-auto"
          >
            <Target className="mr-1.5 size-4 text-primary" />
            Filtrar curso-alvo: {targetCourse}
          </Button>
        )}
      </div>

      {/* 3-Source Score Switcher + Active Scores */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-base">
                Fonte da Nota para Simulação
              </CardTitle>
              <CardDescription>
                Alterne em 1 clique entre seu histórico oficial, simulados do
                FólioENEM ou simulação livre.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setScoreSource("oficial")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  scoreSource === "oficial"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Minha Nota Oficial ENEM
              </button>
              <button
                type="button"
                onClick={() => setScoreSource("simulados")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  scoreSource === "simulados"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Meus Simulados no FólioENEM
              </button>
              <button
                type="button"
                onClick={() => setScoreSource("livre")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  scoreSource === "livre"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Simulação Livre
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {scoreSource === "oficial" && (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
              {officialHistory.length > 0 ? (
                <>
                  <div className="flex items-center gap-2 text-sm">
                    <Award className="size-4 text-primary" />
                    <span>
                      Usando boletim oficial do ENEM{" "}
                      <strong>
                        {
                          (
                            officialHistory.find(
                              (h) => h.id === selectedHistoryId,
                            ) ?? officialHistory[0]
                          ).year
                        }
                      </strong>
                      .
                    </span>
                  </div>
                  {officialHistory.length > 1 && (
                    <select
                      aria-label="Selecionar edição do ENEM"
                      value={selectedHistoryId}
                      onChange={(e) => setSelectedHistoryId(e.target.value)}
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      {officialHistory.map((h) => (
                        <option key={h.id} value={h.id}>
                          ENEM {h.year}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              ) : (
                <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">
                    Você ainda não cadastrou nenhuma edição oficial no Histórico
                    ENEM.
                  </p>
                  <div className="flex gap-2">
                    <Link
                      href="/historico"
                      className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      Cadastrar no Histórico
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setScoreSource("livre")}
                    >
                      Usar Simulação Livre
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {scoreSource === "simulados" && (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3">
              {validSims.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Simulado Concluído (TRI estimada)
                    </label>
                    <select
                      aria-label="Selecionar simulado"
                      value={selectedSimId}
                      onChange={(e) => setSelectedSimId(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      {validSims.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.examTitle} — TRI ~{Math.round(s.estimatedTriScore ?? 0)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Redação Corrigida
                    </label>
                    {gradedEssays.length > 0 ? (
                      <select
                        aria-label="Selecionar redação"
                        value={selectedEssayId}
                        onChange={(e) => setSelectedEssayId(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      >
                        {gradedEssays.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.totalScore} pts — {e.theme.slice(0, 42)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="flex h-9 items-center text-xs text-muted-foreground">
                        Sem redação corrigida (usando base 720 pts).
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">
                    Conclua um simulado no FólioENEM para projetar sua TRI aqui.
                  </p>
                  <div className="flex gap-2">
                    <Link
                      href="/simulados"
                      className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      Ir para Simulados
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setScoreSource("livre")}
                    >
                      Usar Simulação Livre
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {scoreSource === "livre" && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Ajuste fino por área (0 a 1000)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setFreeScores({
                        lc: 580,
                        ch: 600,
                        cn: 570,
                        mt: 610,
                        essay: 700,
                      })
                    }
                  >
                    Base 612
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setFreeScores({
                        lc: 650,
                        ch: 670,
                        cn: 640,
                        mt: 720,
                        essay: 820,
                      })
                    }
                  >
                    Competitivo 700
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setFreeScores({
                        lc: 700,
                        ch: 720,
                        cn: 740,
                        mt: 810,
                        essay: 920,
                      })
                    }
                  >
                    Alta Nota 778
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {(
                  [
                    { key: "lc", label: "Linguagens (LC)" },
                    { key: "ch", label: "Humanas (CH)" },
                    { key: "cn", label: "Natureza (CN)" },
                    { key: "mt", label: "Matemática (MT)" },
                    { key: "essay", label: "Redação" },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="space-y-1.5 rounded-md border border-border bg-background p-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{item.label}</span>
                      <span className="font-mono font-semibold text-primary">
                        {freeScores[item.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1000}
                      step={5}
                      value={freeScores[item.key]}
                      onChange={(e) =>
                        handleSliderChange(item.key, Number(e.target.value))
                      }
                      className="w-full accent-primary"
                    />
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      value={freeScores[item.key]}
                      onChange={(e) =>
                        handleSliderChange(item.key, Number(e.target.value))
                      }
                      className="h-7 font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active 5-score strip */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Linguagens</p>
              <p className="font-mono text-sm font-semibold">
                {Math.round(activeScores.lc)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Humanas</p>
              <p className="font-mono text-sm font-semibold">
                {Math.round(activeScores.ch)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Natureza</p>
              <p className="font-mono text-sm font-semibold">
                {Math.round(activeScores.cn)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Matemática</p>
              <p className="font-mono text-sm font-semibold">
                {Math.round(activeScores.mt)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Redação</p>
              <p className="font-mono text-sm font-semibold">
                {Math.round(activeScores.essay)}
              </p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
              <p className="text-[11px] font-medium text-primary">
                Média Simples
              </p>
              <p className="font-mono text-sm font-bold text-primary">
                {formatScore(simpleAverage)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quota & Profile Assistant */}
      <Card>
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" />
            <span className="text-sm font-medium">
              Assistente de Cotas &amp; Perfil:
            </span>
            <Badge variant="secondary">
              {quotaEligibility.eligibleModalities.length} modalidades elegíveis
            </Badge>
            {quotaEligibility.universidadeGratuitaSC && (
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                Univ. Gratuita SC
              </Badge>
            )}
            {quotaEligibility.transferenciaRetornoGraduado && (
              <Badge variant="outline">Retorno de Graduado</Badge>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setQuotaPanelOpen((prev) => !prev)}
          >
            {quotaPanelOpen ? "Ocultar perfil" : "Configurar cotas e renda"}
            {quotaPanelOpen ? (
              <ChevronUp className="ml-1.5 size-4" />
            ) : (
              <ChevronDown className="ml-1.5 size-4" />
            )}
          </Button>
        </div>

        {quotaPanelOpen && (
          <CardContent className="space-y-4 border-t border-border pt-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-muted/40">
                <input
                  type="checkbox"
                  checked={quotaProfile.publicSchool}
                  onChange={(e) =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      publicSchool: e.target.checked,
                    }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <div>
                  <span className="font-medium">Escola Pública</span>
                  <p className="text-xs text-muted-foreground">
                    Cursou todo o Ensino Médio em escola pública.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-muted/40">
                <input
                  type="checkbox"
                  checked={quotaProfile.isPPIOrQuilombola}
                  onChange={(e) =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      isPPIOrQuilombola: e.target.checked,
                    }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <div>
                  <span className="font-medium">PPI ou Quilombola</span>
                  <p className="text-xs text-muted-foreground">
                    Autodeclarado preto, pardo, indígena ou quilombola.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-muted/40">
                <input
                  type="checkbox"
                  checked={quotaProfile.isPcD}
                  onChange={(e) =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      isPcD: e.target.checked,
                    }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <div>
                  <span className="font-medium">Pessoa com Deficiência</span>
                  <p className="text-xs text-muted-foreground">
                    Possui laudo para reserva de vagas PcD.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-muted/40">
                <input
                  type="checkbox"
                  checked={quotaProfile.livesInSC}
                  onChange={(e) =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      livesInSC: e.target.checked,
                    }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <div>
                  <span className="font-medium">Reside em SC</span>
                  <p className="text-xs text-muted-foreground">
                    Elegível a regras estaduais (Univ. Gratuita SC).
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-muted/40">
                <input
                  type="checkbox"
                  checked={quotaProfile.hasDegree}
                  onChange={(e) =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      hasDegree: e.target.checked,
                    }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <div>
                  <span className="font-medium">Já possui graduação</span>
                  <p className="text-xs text-muted-foreground">
                    Afeta ProUni/FIES e habilita Retorno de Graduado.
                  </p>
                </div>
              </label>

              <div className="space-y-1.5 rounded-lg border border-border p-3">
                <label className="text-xs font-medium">
                  Renda familiar bruta per capita
                </label>
                <select
                  aria-label="Renda familiar per capita"
                  value={String(quotaProfile.incomePerCapitaSM)}
                  onChange={(e) =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      incomePerCapitaSM: Number(e.target.value),
                    }))
                  }
                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="1">Até 1,0 salário mínimo (Lei Cotas)</option>
                  <option value="1.5">Até 1,5 salário mínimo (ProUni 100%)</option>
                  <option value="3">Até 3,0 salários mínimos (ProUni 50% / FIES)</option>
                  <option value="5">Acima de 3,0 salários mínimos</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-muted-foreground">
                Modalidades ativas:
              </span>
              {quotaEligibility.eligibleModalities.map((mod) => (
                <Badge key={mod} variant="secondary" className="font-mono text-[11px]">
                  {mod}
                </Badge>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Main 3 Tabs */}
      <Tabs defaultValue="passes" className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="passes" className="px-3 py-1.5">
            <Target className="mr-1.5 size-4" />
            Onde sua nota passa agora
          </TabsTrigger>
          <TabsTrigger value="alternatives" className="px-3 py-1.5">
            <Sparkles className="mr-1.5 size-4" />
            Áreas &amp; Cursos Alternativos
          </TabsTrigger>
          <TabsTrigger value="pathways" className="px-3 py-1.5">
            <Compass className="mr-1.5 size-4" />
            Portais, Datas &amp; Caminhos Extras
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ONDE SUA NOTA PASSA AGORA */}
        <TabsContent value="passes" className="space-y-4">
          {/* KPIs */}
          <div className="grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "acima_corte" ? "ALL" : "acima_corte",
                )
              }
              className={cn(
                "rounded-xl border p-4 text-left transition-colors",
                statusFilter === "acima_corte"
                  ? "border-emerald-500 bg-emerald-500/10"
                  : "border-border bg-card hover:bg-muted/40",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Acima do corte
                </span>
                <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {kpiCounts.above}
              </p>
              <p className="text-[11px] text-muted-foreground">
                de {kpiCounts.total} opções avaliadas
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "na_disputa" ? "ALL" : "na_disputa",
                )
              }
              className={cn(
                "rounded-xl border p-4 text-left transition-colors",
                statusFilter === "na_disputa"
                  ? "border-amber-500 bg-amber-500/10"
                  : "border-border bg-card hover:bg-muted/40",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Na disputa (até -25 pts)
                </span>
                <TrendingUp className="size-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                {kpiCounts.close}
              </p>
              <p className="text-[11px] text-muted-foreground">
                alcançáveis na lista de espera
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "abaixo_corte" ? "ALL" : "abaixo_corte",
                )
              }
              className={cn(
                "rounded-xl border p-4 text-left transition-colors",
                statusFilter === "abaixo_corte"
                  ? "border-rose-500 bg-rose-500/10"
                  : "border-border bg-card hover:bg-muted/40",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Abaixo do corte / Mínimo
                </span>
                <AlertTriangle className="size-4 text-rose-500" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                {kpiCounts.below}
              </p>
              <p className="text-[11px] text-muted-foreground">
                exigem ganho de nota ou mínimo
              </p>
            </button>
          </div>

          {/* Filter Bar */}
          <Card>
            <CardContent className="pt-4">
              <div className="grid gap-3 md:grid-cols-12">
                <div className="relative md:col-span-4">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar curso, UFSC, UDESC, cidade..."
                    className="pl-8"
                  />
                </div>

                <div className="md:col-span-3">
                  <select
                    aria-label="Filtrar por estado (UF)"
                    value={ufFilter}
                    onChange={(e) => setUfFilter(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="ALL">Todas as UFs ({distinctUfs.length})</option>
                    <option value="SC">Santa Catarina (SC)</option>
                    {distinctUfs
                      .filter((uf) => uf !== "SC")
                      .map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    aria-label="Filtrar por programa"
                    value={programFilter}
                    onChange={(e) => setProgramFilter(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="ALL">Todos programas</option>
                    <option value="sisu">SiSU</option>
                    <option value="prouni">ProUni</option>
                    <option value="fies">FIES</option>
                    <option value="udesc">UDESC</option>
                  </select>
                </div>

                <div className="md:col-span-3">
                  <select
                    aria-label="Filtrar por turno"
                    value={shiftFilter}
                    onChange={(e) => setShiftFilter(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="ALL">Todos os turnos</option>
                    {distinctShifts.map((shift) => (
                      <option key={shift} value={shift}>
                        {shift}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={onlyEligible}
                    onChange={(e) => setOnlyEligible(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Mostrar somente modalidades elegíveis pelo meu perfil
                </label>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Filter className="size-3.5" />
                  <span>
                    Exibindo <strong>{filteredEvaluations.length}</strong>{" "}
                    resultados
                  </span>
                  {(ufFilter !== "ALL" ||
                    programFilter !== "ALL" ||
                    shiftFilter !== "ALL" ||
                    statusFilter !== "ALL" ||
                    searchQuery !== "") && (
                    <button
                      type="button"
                      onClick={() => {
                        setUfFilter("ALL");
                        setProgramFilter("ALL");
                        setShiftFilter("ALL");
                        setStatusFilter("ALL");
                        setSearchQuery("");
                      }}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Course Cards */}
          {filteredEvaluations.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-medium">
                  Nenhum curso encontrado com esses filtros.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tente limpar a busca, trocar a UF ou desmarcar o filtro de
                  modalidades elegíveis.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {filteredEvaluations.map((ev) => (
                <CourseEvaluationCard key={ev.course.id} evaluation={ev} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: ÁREAS & CURSOS ALTERNATIVOS */}
        <TabsContent value="alternatives" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Seu Perfil de Força por Área
              </CardTitle>
              <CardDescription>
                Análise determinística baseada nas suas notas atuais — sem uso de
                IA externa.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {strongestAreas.map((area, idx) => (
                  <div
                    key={area.area}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs",
                      idx < 2
                        ? "border-primary/40 bg-primary/5 font-medium"
                        : "border-border bg-background text-muted-foreground",
                    )}
                  >
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{idx + 1}
                    </span>
                    <span>{area.label}</span>
                    <span className="font-mono font-semibold text-foreground">
                      {Math.round(area.score)}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Priorizamos cursos onde sua nota já passa ou está na disputa
                (-25 pts) e que têm afinidade com{" "}
                <strong>{strongestAreas[0]?.label}</strong> e{" "}
                <strong>{strongestAreas[1]?.label}</strong>.
              </p>
            </CardContent>
          </Card>

          {alternativeRecommendations.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-medium">
                  Ainda não há cursos alternativos na faixa de corte para essa
                  pontuação.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Experimente simular notas maiores ou desmarcar a restrição de
                  cotas para explorar mais opções.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {alternativeRecommendations.map((rec) => (
                <Card
                  key={rec.evaluation.course.id}
                  className="flex flex-col justify-between"
                >
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[11px]">
                        {rec.affinityCluster}
                      </Badge>
                      <ClassificationBadge
                        classification={rec.evaluation.classification}
                      />
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {rec.evaluation.course.course_name}
                    </CardTitle>
                    <CardDescription>
                      {rec.evaluation.course.institution_sigla} •{" "}
                      {rec.evaluation.course.city}/{rec.evaluation.course.uf} •{" "}
                      {rec.evaluation.course.modality_code}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <p className="rounded-md bg-muted/50 px-2.5 py-2 text-muted-foreground">
                      <Sparkles className="mr-1.5 inline size-3.5 text-primary" />
                      {rec.reason}
                    </p>
                    <div className="flex items-center justify-between border-t border-border pt-2.5">
                      <div>
                        <span className="text-muted-foreground">
                          Sua média ponderada:{" "}
                        </span>
                        <strong className="font-mono text-sm">
                          {formatScore(rec.evaluation.weightedScore)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Corte: </span>
                        <strong className="font-mono text-sm">
                          {formatScore(rec.evaluation.cutoffScore)}
                        </strong>
                        <span
                          className={cn(
                            "ml-1.5 font-mono font-semibold",
                            rec.evaluation.delta >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400",
                          )}
                        >
                          ({rec.evaluation.delta >= 0 ? "+" : ""}
                          {formatScore(rec.evaluation.delta)})
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: PORTAIS, DATAS & CAMINHOS EXTRAS */}
        <TabsContent value="pathways" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Programas federais, estaduais de SC e vias sem nota do ENEM.
            </p>
            <div className="flex gap-1.5 rounded-lg bg-muted p-1">
              {(
                [
                  { id: "ALL", label: "Todos" },
                  { id: "SC", label: "Santa Catarina (SC)" },
                  { id: "BR", label: "Nacional (BR)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPathwayRegionFilter(opt.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    pathwayRegionFilter === opt.id
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredPathways.map((pathway) => {
              const rules = parseJsonList(pathway.eligibility_rules_json);
              const events = parseJsonList(pathway.calendar_events_json);
              const docs = parseJsonList(pathway.required_docs_json);

              return (
                <Card key={pathway.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={pathway.uses_enem ? "default" : "secondary"}
                        >
                          {pathway.uses_enem ? "Usa ENEM" : "Critério Próprio"}
                        </Badge>
                        <Badge variant="outline">
                          {pathway.region === "SC"
                            ? "Santa Catarina"
                            : "Nacional (BR)"}
                        </Badge>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Verificado em {formatDateBr(pathway.last_verified_at)}
                      </span>
                    </div>
                    <CardTitle className="mt-1.5 text-lg">
                      {pathway.name}
                    </CardTitle>
                    <CardDescription className="capitalize">
                      Categoria: {pathway.category}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 text-xs">
                    {rules.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 font-semibold text-foreground">
                          <GraduationCap className="size-3.5 text-primary" />
                          Regras de Elegibilidade
                        </p>
                        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                          {rules.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {events.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 font-semibold text-foreground">
                          <Calendar className="size-3.5 text-primary" />
                          Janelas e Cronograma
                        </p>
                        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                          {events.map((ev, i) => (
                            <li key={i}>{ev}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {docs.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 font-semibold text-foreground">
                          <FileCheck2 className="size-3.5 text-primary" />
                          Documentos Exigidos
                        </p>
                        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                          {docs.map((doc, i) => (
                            <li key={i}>{doc}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="border-t border-border pt-3">
                      <a
                        href={pathway.official_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                      >
                        <BookOpen className="size-3.5" />
                        Acessar portal oficial
                        <ArrowUpRight className="size-3.5" />
                      </a>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ClassificationBadge({
  classification,
}: {
  classification: CourseClassification;
}) {
  if (classification === "acima_corte") {
    return (
      <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
        Acima do Corte
      </Badge>
    );
  }
  if (classification === "na_disputa") {
    return (
      <Badge className="bg-amber-500 text-white hover:bg-amber-500">
        Na Disputa
      </Badge>
    );
  }
  return <Badge variant="destructive">Abaixo do Corte</Badge>;
}

function CourseEvaluationCard({
  evaluation,
}: {
  evaluation: CourseEvaluation;
}) {
  const { course, weightedScore, cutoffScore, delta, eliminatedByMinimum, minimumViolations, roi } =
    evaluation;

  return (
    <Card className="transition-colors hover:border-primary/40">
      <CardContent className="space-y-3 pt-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="font-mono text-[11px]">
                {PROGRAM_LABELS[course.program]} {course.edition_year}
              </Badge>
              <Badge variant="outline" className="font-mono text-[11px]">
                {course.modality_code}
              </Badge>
              <Badge variant="outline" className="text-[11px] capitalize">
                {course.degree} • {course.shift}
              </Badge>
              {course.uf === "SC" && (
                <Badge
                  variant="outline"
                  className="border-primary/40 text-[11px] text-primary"
                >
                  SC
                </Badge>
              )}
            </div>

            <h3 className="text-base font-semibold leading-snug">
              {course.course_name}
            </h3>

            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {course.institution_sigla}
              </span>
              <span>— {course.institution_name}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" />
                {course.city}/{course.uf}
                {course.campus ? ` (${course.campus})` : ""}
              </span>
              {course.vacancies !== null && (
                <span>• {course.vacancies} vagas</span>
              )}
            </p>
          </div>

          <div className="flex shrink-0 flex-row items-center justify-between gap-4 rounded-lg border border-border bg-muted/30 px-3.5 py-2 md:flex-col md:items-end md:justify-center md:gap-1">
            <ClassificationBadge classification={evaluation.classification} />
            <div className="text-right">
              <div className="flex items-baseline gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Sua média:
                </span>
                <span className="font-mono text-base font-bold">
                  {formatScore(weightedScore)}
                </span>
              </div>
              <div className="flex items-baseline gap-2 text-xs">
                <span className="text-muted-foreground">
                  Corte: {formatScore(cutoffScore)}
                </span>
                <span
                  className={cn(
                    "font-mono font-semibold",
                    delta >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400",
                  )}
                >
                  {delta >= 0 ? "+" : ""}
                  {formatScore(delta)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Minimum score alert */}
        {eliminatedByMinimum && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <strong>Eliminado por nota mínima:</strong>{" "}
              {minimumViolations
                .map(
                  (v) =>
                    `${v.label} (${Math.round(v.userScore)} < mínimo ${Math.round(v.minRequired)})`,
                )
                .join(" • ")}
            </div>
          </div>
        )}

        {/* Weights & ROI insight */}
        <div className="flex flex-col gap-2 border-t border-border pt-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-muted-foreground">
            <span>Pesos:</span>
            <span>LC ×{course.weight_lc}</span>
            <span>• CH ×{course.weight_ch}</span>
            <span>• CN ×{course.weight_cn}</span>
            <span>• MT ×{course.weight_mt}</span>
            <span>• Red ×{course.weight_essay}</span>
          </div>

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <TrendingUp className="size-3.5 shrink-0 text-primary" />
            <span>
              Maior retorno:{" "}
              <strong className="text-foreground">{roi.bestAreaLabel}</strong>{" "}
              (+10 pts = +{formatScore(roi.gainPerTenRawPoints)} na média
              {roi.rawPointsToCloseGap !== null
                ? `; ~${Math.ceil(roi.rawPointsToCloseGap)} pts brutos fecham o corte`
                : ""}
              )
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
