"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import katex from "katex";
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  FunctionSquare,
  GraduationCap,
  PenTool,
  Play,
  Repeat,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";
import { evaluateCourse, type EnemScoreSet } from "@/lib/admission/calculator";
import { computeWritingProfile } from "@/lib/pedagogy/writing-profile";
import { useWorkspace } from "@/lib/store/workspace-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AREA_META: Array<{
  key: "LC" | "CH" | "CN" | "MT";
  label: string;
  short: string;
  barClass: string;
  badgeClass: string;
}> = [
  {
    key: "LC",
    label: "Linguagens",
    short: "LC",
    barClass: "bg-[#1450F5] dark:bg-[#3B82F6]",
    badgeClass: "text-[#1450F5] dark:text-[#3B82F6]",
  },
  {
    key: "CH",
    label: "Humanas",
    short: "CH",
    barClass: "bg-[#FFD000]",
    badgeClass: "text-amber-600 dark:text-[#FFD000]",
  },
  {
    key: "CN",
    label: "Natureza",
    short: "CN",
    barClass: "bg-[#00B517]",
    badgeClass: "text-[#00B517]",
  },
  {
    key: "MT",
    label: "Matemática",
    short: "MT",
    barClass: "bg-indigo-500 dark:bg-indigo-400",
    badgeClass: "text-indigo-600 dark:text-indigo-400",
  },
];

const WEEKDAY_PT = ["D", "S", "T", "Q", "Q", "S", "S"];

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hashDayKey(dayKey: string): number {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function formatRemainingTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}min restantes`;
  return `${m}min restantes`;
}

export function DashboardHub() {
  const { data, navigate, setOnboardingOpen } = useWorkspace();
  const { profile, dashboard, practice, account } = data;
  const answers = dashboard.answers;

  const [flashcardFlipped, setFlashcardFlipped] = useState(false);

  const dailyGoal = Math.max(5, profile.daily_goal_questions || 20);
  const todayKey = useMemo(() => toLocalDayKey(new Date()), []);
  const daySeed = useMemo(() => hashDayKey(todayKey), [todayKey]);

  const { todayCount, last7Days } = useMemo(() => {
    const countsByDay = new Map<string, number>();
    for (const ans of answers) {
      if (!ans.answered_at) continue;
      const dayKey = toLocalDayKey(new Date(ans.answered_at));
      countsByDay.set(dayKey, (countsByDay.get(dayKey) ?? 0) + 1);
    }

    const days: Array<{
      key: string;
      weekday: string;
      count: number;
      hitGoal: boolean;
      isToday: boolean;
    }> = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const key = toLocalDayKey(d);
      const count = countsByDay.get(key) ?? 0;
      days.push({
        key,
        weekday: WEEKDAY_PT[d.getDay()] ?? "•",
        count,
        hitGoal: count >= dailyGoal,
        isToday: key === todayKey,
      });
    }

    return {
      todayCount: countsByDay.get(todayKey) ?? 0,
      last7Days: days,
    };
  }, [answers, dailyGoal, todayKey]);

  const activeDaysStreak = useMemo(
    () => last7Days.filter((d) => d.count > 0).length,
    [last7Days],
  );

  // Dose do Dia determinística pelo dia YYYY-MM-DD
  const dailyFormula = useMemo(() => {
    if (practice.formulas.length === 0) return null;
    return practice.formulas[daySeed % practice.formulas.length];
  }, [practice.formulas, daySeed]);

  const dailyFormulaHtml = useMemo(() => {
    if (!dailyFormula?.latex) return "";
    try {
      return katex.renderToString(dailyFormula.latex, {
        displayMode: false,
        throwOnError: false,
      });
    } catch {
      return dailyFormula.latex;
    }
  }, [dailyFormula]);

  const dailyFlashcard = useMemo(() => {
    if (practice.sampleFlashcards.length === 0) return null;
    return practice.sampleFlashcards[daySeed % practice.sampleFlashcards.length];
  }, [practice.sampleFlashcards, daySeed]);

  // Area stats + baseline scores from latest official history
  const latestHistory = account.examHistory[0] ?? null;
  const latestEssay =
    dashboard.recentEssays[0]?.total_score ?? latestHistory?.essay_score ?? null;

  const areaStats = useMemo(() => {
    return AREA_META.map((area) => {
      const areaAnswers = answers.filter((a) => a.area === area.key);
      const total = areaAnswers.length;
      const correct = areaAnswers.filter((a) => a.is_correct).length;
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : null;

      const historyScore =
        area.key === "LC"
          ? latestHistory?.lc_score ?? null
          : area.key === "CH"
            ? latestHistory?.ch_score ?? null
            : area.key === "CN"
              ? latestHistory?.cn_score ?? null
              : latestHistory?.mt_score ?? null;

      const targetScore =
        area.key === "LC"
          ? profile.target_score_lc ?? 700
          : area.key === "CH"
            ? profile.target_score_ch ?? 700
            : area.key === "CN"
              ? profile.target_score_cn ?? 700
              : profile.target_score_mt ?? 750;

      const weight =
        area.key === "LC"
          ? profile.course_weights_json?.lc ?? 1
          : area.key === "CH"
            ? profile.course_weights_json?.ch ?? 1
            : area.key === "CN"
              ? profile.course_weights_json?.cn ?? 1
              : profile.course_weights_json?.mt ?? 1;

      const currentProgressPct =
        historyScore !== null
          ? Math.min(100, Math.round((historyScore / Math.max(1, targetScore)) * 100))
          : accuracy !== null
            ? accuracy
            : 0;

      const delta =
        historyScore !== null ? Math.round(historyScore - targetScore) : null;

      return {
        ...area,
        total,
        correct,
        accuracy,
        historyScore,
        targetScore,
        weight,
        delta,
        progressPct: currentProgressPct,
      };
    });
  }, [answers, latestHistory, profile]);

  const weakestArea = useMemo(() => {
    const sorted = [...areaStats].sort((a, b) => {
      const scoreA = (a.accuracy ?? 50) - a.weight * 8;
      const scoreB = (b.accuracy ?? 50) - b.weight * 8;
      return scoreA - scoreB;
    });
    return sorted[0];
  }, [areaStats]);

  // Foco de Hoje (Simulado ativo OU sessão ideal pela área prioritária)
  const focusRecommendation = useMemo(() => {
    if (dashboard.dueCount >= 5) {
      return {
        eyebrow: "Revisão Espaçada SM-2",
        title: `Revisar ${dashboard.dueCount} itens pendentes hoje`,
        description:
          "Consolidar seus erros recentes antes de avançar evita perder pontos fáceis na TRI.",
        ctaLabel: "Iniciar Revisão",
        onClick: () => navigate("practice", "review"),
        icon: Repeat,
      };
    }

    if (profile.main_bottleneck === "redacao") {
      return {
        eyebrow: `Foco: Redação · Meta ${profile.target_score_essay ?? 900}`,
        title: "Treinar proposta na folha oficial de 30 linhas",
        description:
          "Redação tem alto peso isolado. Reforce repertório produtivo e fechamento da C5.",
        ctaLabel: "Abrir Laboratório de Redação",
        onClick: () => navigate("essay"),
        icon: PenTool,
      };
    }

    const focusArea = weakestArea ?? areaStats[0];
    const courseLabel = profile.target_course
      ? `${profile.target_course}${profile.target_uf ? ` (${profile.target_uf})` : ""}`
      : `ENEM ${profile.target_exam_year}`;

    return {
      eyebrow: `Prioridade para ${courseLabel}`,
      title: `Praticar ${focusArea.label} (${focusArea.short} · peso ${focusArea.weight})`,
      description:
        focusArea.accuracy !== null
          ? `Seu acerto atual em ${focusArea.short} é ${focusArea.accuracy}%. Complete ${Math.max(5, dailyGoal - todayCount)} questões para fechar a meta de hoje.`
          : `Resolva uma bateria focada em ${focusArea.label} para calibrar seu domínio inicial.`,
      ctaLabel: `Praticar ${focusArea.label}`,
      onClick: () => navigate("practice", "questions"),
      icon: BookOpen,
    };
  }, [
    dashboard.dueCount,
    profile.main_bottleneck,
    profile.target_score_essay,
    profile.target_course,
    profile.target_uf,
    profile.target_exam_year,
    weakestArea,
    areaStats,
    dailyGoal,
    todayCount,
    navigate,
  ]);

  // Alvo no Ingresso: Curso-alvo direto OU melhor encaixe em SC
  const admissionSummary = useMemo(() => {
    const scoreSet: EnemScoreSet = {
      lc: latestHistory?.lc_score ?? profile.target_score_lc ?? 640,
      ch: latestHistory?.ch_score ?? profile.target_score_ch ?? 660,
      cn: latestHistory?.cn_score ?? profile.target_score_cn ?? 630,
      mt: latestHistory?.mt_score ?? profile.target_score_mt ?? 690,
      essay: latestEssay ?? profile.target_score_essay ?? 800,
    };
    const isUsingTargets = !latestHistory;

    const courses = account.cutoffCourses;
    const evaluations = courses.map((c) => evaluateCourse(scoreSet, c));
    const aboveCount = evaluations.filter(
      (e) => e.classification === "acima_corte",
    ).length;

    const targetName = (profile.target_course ?? "").trim().toLowerCase();
    const targetUf = (profile.target_uf ?? "").trim().toUpperCase();

    let featured = targetName
      ? evaluations.find(
          (e) =>
            e.course.course_name.toLowerCase().includes(targetName) &&
            (!targetUf || e.course.uf.toUpperCase() === targetUf),
        ) ??
        evaluations.find((e) =>
          e.course.course_name.toLowerCase().includes(targetName),
        ) ??
        null
      : null;

    if (!featured && evaluations.length > 0) {
      const scCourses = evaluations.filter(
        (e) => e.course.uf.toUpperCase() === "SC",
      );
      const pool = scCourses.length > 0 ? scCourses : evaluations;
      featured = [...pool].sort((a, b) => b.delta - a.delta)[0] ?? null;
    }

    return {
      totalCourses: courses.length,
      aboveCount,
      isUsingTargets,
      featured,
    };
  }, [account.cutoffCourses, latestHistory, latestEssay, profile]);

  const writingProfile = useMemo(() => {
    if (profile.writing_profile_json) return profile.writing_profile_json;
    return computeWritingProfile(dashboard.recentEssays);
  }, [profile.writing_profile_json, dashboard.recentEssays]);

  const firstName =
    profile.full_name?.split(" ")[0] ||
    data.user.name.split(" ")[0] ||
    "Estudante";

  const dailyPct = Math.min(100, Math.round((todayCount / dailyGoal) * 100));
  const activeSim = dashboard.activeSimulation;
  const FocusIcon = focusRecommendation.icon;
  const essayTarget = profile.target_score_essay ?? 900;
  const essayProgressPct =
    latestEssay !== null
      ? Math.min(100, Math.round((latestEssay / Math.max(1, essayTarget)) * 100))
      : 0;

  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Topo aberto (sem card) */}
        <header className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-border/70">
          <div className="space-y-1">
            <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
              Olá, {firstName}
            </h1>
            <p className="text-sm text-muted-foreground">
              {profile.target_course
                ? `Meta: ${profile.target_course}${profile.target_uf ? ` · ${profile.target_uf}` : ""} · ENEM ${profile.target_exam_year}`
                : `ENEM ${profile.target_exam_year} · Plano personalizado`}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setOnboardingOpen(true)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Recalibrar Diagnóstico
          </Button>
        </header>

        {/* Grid 2 colunas equilibrado (items-start, zero buracos vazios) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-6 lg:gap-8">
          {/* COLUNA ESQUERDA (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Foco de Hoje */}
            <section className="rounded-2xl border border-primary/25 bg-card p-5 sm:p-6 space-y-4">
              {activeSim ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-primary">
                      <Play className="w-3.5 h-3.5" />
                      Foco de Hoje · Simulado em andamento
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                      <Clock className="w-3.5 h-3.5" />
                      {formatRemainingTime(activeSim.remaining_seconds)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="font-heading text-xl font-bold text-foreground leading-snug">
                      {activeSim.exam_title ?? "Caderno Oficial ENEM"}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Progresso atual:{" "}
                      <span className="font-mono font-semibold text-foreground tabular-nums">
                        {activeSim.answered_count ?? 0}/{activeSim.total_questions ?? 90} questões
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Link
                      href={`/simulados/${activeSim.id}`}
                      className={buttonVariants({ size: "md" })}
                    >
                      Retomar Simulado
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={() => navigate("simulados", "custom")}
                    >
                      <FileText className="w-4 h-4" />
                      Novo Simulado
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-primary">
                    <FocusIcon className="w-3.5 h-3.5" />
                    Foco de Hoje · {focusRecommendation.eyebrow}
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-heading text-xl font-bold text-foreground leading-snug">
                      {focusRecommendation.title}
                    </h2>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {focusRecommendation.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      type="button"
                      size="md"
                      onClick={focusRecommendation.onClick}
                    >
                      {focusRecommendation.ctaLabel}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={() => navigate("simulados", "custom")}
                    >
                      Novo Simulado
                    </Button>
                  </div>
                </>
              )}
            </section>

            {/* 2. Dose do Dia (1 Fórmula Essencial + 1 Flashcard Rápido) */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h2 className="font-heading text-sm font-semibold text-foreground">
                    Dose do Dia
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {todayKey}
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {/* 1 Fórmula Essencial */}
                <div className="rounded-xl border border-border/80 bg-secondary/20 p-4 flex flex-col justify-between gap-3">
                  {dailyFormula ? (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
                            {dailyFormula.discipline} · {dailyFormula.topic}
                          </span>
                          <FunctionSquare className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        </div>
                        <div className="text-xs font-semibold text-foreground">
                          {dailyFormula.title}
                        </div>
                        <div
                          className="py-2 px-2.5 rounded-lg bg-background/80 border border-border/60 overflow-x-auto text-sm text-foreground"
                          dangerouslySetInnerHTML={{ __html: dailyFormulaHtml }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate("practice", "formulas")}
                        className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 self-start cursor-pointer"
                      >
                        Abrir Fórmulas
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      Nenhuma fórmula carregada no catálogo.
                    </div>
                  )}
                </div>

                {/* 1 Flashcard Rápido */}
                <div className="rounded-xl border border-border/80 bg-secondary/20 p-4 flex flex-col justify-between gap-3">
                  {dailyFlashcard ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setFlashcardFlipped((prev) => !prev)}
                        className="text-left space-y-2 cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
                            {dailyFlashcard.discipline} · {flashcardFlipped ? "Resposta" : "Pergunta"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground group-hover:text-foreground">
                            <RotateCw className="w-3 h-3" />
                            Virar
                          </span>
                        </div>
                        <p className="text-xs text-foreground leading-relaxed line-clamp-4">
                          {flashcardFlipped
                            ? dailyFlashcard.back_md
                            : dailyFlashcard.front_md}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("practice", "review")}
                        className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 self-start cursor-pointer"
                      >
                        Abrir Revisão ({dashboard.dueCount} na fila)
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      Nenhum flashcard disponível hoje.
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 3. Ritmo Semanal (faixa aberta sem caixas pesadas) */}
            <section className="pt-2 border-t border-border/70 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <Target className="w-3.5 h-3.5 text-primary" />
                  <span>Ritmo Semanal</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {todayCount} / {dailyGoal} questões hoje
                  </span>
                </div>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {activeDaysStreak}/7 dias ativos
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    todayCount >= dailyGoal ? "bg-[#00B517]" : "bg-primary",
                  )}
                  style={{ width: `${dailyPct}%` }}
                />
              </div>

              <div className="grid grid-cols-7 gap-2">
                {last7Days.map((day) => (
                  <div
                    key={day.key}
                    title={`${day.count} questões`}
                    className={cn(
                      "flex flex-col items-center justify-center py-1.5 rounded-lg border text-[11px] font-mono transition-colors",
                      day.hitGoal
                        ? "border-[#00B517]/50 bg-[#00B517]/15 text-[#00B517] font-semibold"
                        : day.count > 0
                          ? "border-primary/35 bg-primary/5 text-foreground"
                          : "border-border/70 bg-transparent text-muted-foreground",
                      day.isToday && "ring-1 ring-primary/60",
                    )}
                  >
                    <span>{day.weekday}</span>
                    <span className="text-[10px] tabular-nums">{day.count}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* COLUNA DIREITA (5 cols) */}
          <aside className="lg:col-span-5 space-y-6">
            {/* 1. Domínio & Metas por Área */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  Domínio &amp; Metas por Área
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("account", "history")}
                  className="text-xs text-primary hover:underline cursor-pointer"
                >
                  Ver histórico
                </button>
              </div>

              <div className="space-y-3.5">
                {areaStats.map((area) => (
                  <div key={area.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        <span className={cn("font-mono font-semibold mr-1.5", area.badgeClass)}>
                          {area.short}
                        </span>
                        {area.label}
                      </span>
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {area.historyScore !== null ? (
                          <>
                            <span className="text-foreground font-medium">
                              {area.historyScore}
                            </span>{" "}
                            / {area.targetScore}
                            {area.delta !== null && (
                              <span
                                className={cn(
                                  "ml-1.5 text-[10px]",
                                  area.delta >= 0 ? "text-[#00B517]" : "text-muted-foreground",
                                )}
                              >
                                ({area.delta >= 0 ? "+" : ""}
                                {area.delta})
                              </span>
                            )}
                          </>
                        ) : area.accuracy !== null ? (
                          `${area.accuracy}% acerto · Meta ${area.targetScore}`
                        ) : (
                          `Meta ${area.targetScore}`
                        )}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-300", area.barClass)}
                        style={{ width: `${area.progressPct}%` }}
                      />
                    </div>
                  </div>
                ))}

                {/* Redação */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      <span className="font-mono font-semibold text-primary mr-1.5">
                        RED
                      </span>
                      Redação INEP
                    </span>
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {latestEssay !== null ? (
                        <>
                          <span className="text-foreground font-medium">
                            {latestEssay}
                          </span>{" "}
                          / {essayTarget}
                        </>
                      ) : (
                        `Meta ${essayTarget}`
                      )}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1450F5] dark:bg-[#3B82F6] transition-all duration-300"
                      style={{ width: `${essayProgressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Alvo no Ingresso */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-primary" />
                  <h2 className="font-heading text-sm font-semibold text-foreground">
                    Alvo no Ingresso
                  </h2>
                </div>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                  {admissionSummary.aboveCount} cursos alcançáveis
                </span>
              </div>

              {admissionSummary.featured ? (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground truncate">
                        {admissionSummary.featured.course.course_name}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {admissionSummary.featured.course.institution_sigla} (
                        {admissionSummary.featured.course.uf}) ·{" "}
                        {admissionSummary.isUsingTargets
                          ? "Simulação com metas"
                          : "Com sua última nota"}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "font-mono text-xs font-semibold shrink-0 px-2 py-0.5 rounded-md",
                        admissionSummary.featured.delta >= 0
                          ? "bg-[#00B517]/15 text-[#00B517]"
                          : "bg-amber-500/15 text-amber-600 dark:text-[#FFD000]",
                      )}
                    >
                      {admissionSummary.featured.delta >= 0
                        ? `+${admissionSummary.featured.delta.toFixed(1)} pts`
                        : `Faltam ${Math.abs(admissionSummary.featured.delta).toFixed(1)} pts`}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          admissionSummary.featured.delta >= 0
                            ? "bg-[#00B517]"
                            : "bg-primary",
                        )}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (admissionSummary.featured.weightedScore /
                                Math.max(1, admissionSummary.featured.cutoffScore)) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                      <span>
                        Sua média:{" "}
                        <strong className="text-foreground">
                          {admissionSummary.featured.weightedScore.toFixed(1)}
                        </strong>
                      </span>
                      <span>
                        Corte: {admissionSummary.featured.cutoffScore.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Defina um curso-alvo no Diagnóstico para acompanhar sua nota de corte.
                </p>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => navigate("account", "admission")}
              >
                Abrir Simulador
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </section>

            {/* 3. Resumo do DNA de Escrita */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-primary" />
                  <h2 className="font-heading text-sm font-semibold text-foreground">
                    DNA de Escrita
                  </h2>
                </div>
                {writingProfile && (
                  <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                    Média {writingProfile.avgTotal} pts
                  </span>
                )}
              </div>

              {writingProfile ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-5 gap-1.5">
                    {(["c1", "c2", "c3", "c4", "c5"] as const).map((key) => {
                      const score = writingProfile.averages[key];
                      const isWeakest = writingProfile.weakest.key === key;
                      return (
                        <div
                          key={key}
                          className={cn(
                            "rounded-lg border px-2 py-1.5 text-center",
                            isWeakest
                              ? "border-amber-500/40 bg-amber-500/10"
                              : "border-border/80 bg-secondary/20",
                          )}
                        >
                          <div className="font-mono text-[10px] uppercase text-muted-foreground">
                            {key.toUpperCase()}
                          </div>
                          <div className="font-mono text-xs font-semibold tabular-nums text-foreground">
                            {score}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="text-xs text-muted-foreground leading-relaxed">
                    <span className="font-medium text-foreground">
                      Destravar agora:
                    </span>{" "}
                    {writingProfile.weakest.label} ({writingProfile.weakest.score} pts)
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Envie sua primeira redação ou cadastre notas de ENEMs anteriores para gerar seu DNA de Escrita (C1–C5).
                </p>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => navigate("essay")}
              >
                Abrir Laboratório de Redação
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
