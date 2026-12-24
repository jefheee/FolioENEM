"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Flame,
  GraduationCap,
  PenTool,
  Play,
  Repeat,
  Shuffle,
  SlidersHorizontal,
  Target,
} from "lucide-react";
import { evaluateCourse, type EnemScoreSet } from "@/lib/admission/calculator";
import { useWorkspace } from "@/lib/store/workspace-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AREA_META: Array<{
  key: "LC" | "CH" | "CN" | "MT";
  label: string;
  short: string;
}> = [
  { key: "LC", label: "Linguagens", short: "LC" },
  { key: "CH", label: "Humanas", short: "CH" },
  { key: "CN", label: "Natureza", short: "CN" },
  { key: "MT", label: "Matemática", short: "MT" },
];

const WEEKDAY_PT = ["D", "S", "T", "Q", "Q", "S", "S"];

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DashboardHub() {
  const { data, navigate, setOnboardingOpen } = useWorkspace();
  const { profile, dashboard, account } = data;
  const answers = dashboard.answers;

  const dailyGoal = Math.max(5, profile.daily_goal_questions || 20);
  const todayKey = useMemo(() => toLocalDayKey(new Date()), []);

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

  // Area accuracy + baseline scores from latest official history
  const latestHistory = account.examHistory[0] ?? null;
  const latestEssay = dashboard.recentEssays[0]?.total_score ?? latestHistory?.essay_score ?? null;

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

      return {
        ...area,
        total,
        correct,
        accuracy,
        historyScore,
        targetScore,
        weight,
        progressPct: currentProgressPct,
      };
    });
  }, [answers, latestHistory, profile]);

  // Weakest weighted area for recommendation
  const weakestArea = useMemo(() => {
    const sorted = [...areaStats].sort((a, b) => {
      const scoreA = (a.accuracy ?? 50) - a.weight * 8;
      const scoreB = (b.accuracy ?? 50) - b.weight * 8;
      return scoreA - scoreB;
    });
    return sorted[0];
  }, [areaStats]);

  // Next step recommendation
  const nextStep = useMemo(() => {
    if (dashboard.activeSimulation) {
      return {
        eyebrow: "Simulado em andamento",
        title: `Retomar ${dashboard.activeSimulation.exam_title ?? "seu Caderno Oficial"}`,
        description:
          "Você tem uma prova pausada. Continue exatamente da questão onde parou para manter o ritmo real.",
        ctaLabel: "Retomar Simulado",
        href: `/simulados/${dashboard.activeSimulation.id}`,
        icon: Play,
      };
    }

    if (dashboard.dueCount >= 5) {
      return {
        eyebrow: "Revisão Espaçada SM-2",
        title: `Revisar ${dashboard.dueCount} questões e flashcards pendentes`,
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
        title: "Escrever ou revisar proposta na folha oficial de 30 linhas",
        description:
          "Redação costuma ter o maior peso isolado. Treine repertório e fechamento de C5 hoje.",
        ctaLabel: "Abrir Oficina de Redação",
        onClick: () => navigate("essay"),
        icon: PenTool,
      };
    }

    const focusArea = weakestArea ?? areaStats[0];
    const courseLabel = profile.target_course
      ? `${profile.target_course}${profile.target_uf ? ` (${profile.target_uf})` : ""}`
      : "seu objetivo no ENEM";

    return {
      eyebrow: `Prioridade para ${courseLabel}`,
      title: `Praticar ${focusArea.label} (${focusArea.short} · peso ${focusArea.weight})`,
      description:
        focusArea.accuracy !== null
          ? `Seu acerto atual em ${focusArea.short} está em ${focusArea.accuracy}%. Complete ${Math.max(5, dailyGoal - todayCount)} questões para fechar a meta de hoje.`
          : `Comece resolvendo uma bateria focada em ${focusArea.label} para calibrar seu domínio.`,
      ctaLabel: `Praticar ${focusArea.label}`,
      onClick: () => navigate("practice", "questions"),
      icon: BookOpen,
    };
  }, [
    dashboard.activeSimulation,
    dashboard.dueCount,
    profile.main_bottleneck,
    profile.target_score_essay,
    profile.target_course,
    profile.target_uf,
    weakestArea,
    areaStats,
    dailyGoal,
    todayCount,
    navigate,
  ]);

  // Admission thermometer summary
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
    const targetMatch = targetName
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

    return {
      totalCourses: courses.length,
      aboveCount,
      isUsingTargets,
      targetMatch,
    };
  }, [account.cutoffCourses, latestHistory, latestEssay, profile]);

  const dailyPct = Math.min(100, Math.round((todayCount / dailyGoal) * 100));
  const NextStepIcon = nextStep.icon;

  return (
    <div className="h-full w-full overflow-y-auto lg:overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 h-full gap-5 p-4 sm:p-6 max-w-7xl mx-auto">
        {/* COLUNA PRINCIPAL (7 cols — Foco do Dia) */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-4 min-h-0">
          {/* Header compacto */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-heading text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
                Olá, {profile.full_name?.split(" ")[0] || data.user.name.split(" ")[0]}
              </h1>
              <p className="text-xs text-muted-foreground">
                {profile.target_course
                  ? `Foco: ${profile.target_course}${profile.target_uf ? ` · ${profile.target_uf}` : ""} · ENEM ${profile.target_exam_year}`
                  : `Plano ENEM ${profile.target_exam_year}`}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOnboardingOpen(true)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Recalibrar Diagnóstico
            </Button>
          </div>

          {/* Card Destaque: Seu próximo passo hoje */}
          <div className="flex-1 flex flex-col justify-between rounded-xl border border-primary/30 bg-card p-5 sm:p-6 shadow-sm">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider">
                <NextStepIcon className="w-3.5 h-3.5" />
                {nextStep.eyebrow}
              </div>
              <h2 className="font-heading text-xl sm:text-2xl font-semibold leading-snug text-foreground">
                {nextStep.title}
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
                {nextStep.description}
              </p>
            </div>

            <div className="pt-4">
              {nextStep.href ? (
                <Link
                  href={nextStep.href}
                  className={buttonVariants({ size: "lg" })}
                >
                  {nextStep.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <Button type="button" size="lg" onClick={nextStep.onClick}>
                  {nextStep.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Meta diária + Consistência 7 dias */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-primary" />
                  Meta de hoje
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {todayCount} / {dailyGoal} questões
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {todayCount >= dailyGoal
                  ? "Meta diária concluída! Excelente consistência."
                  : `Faltam ${dailyGoal - todayCount} questões para bater a meta de hoje.`}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-primary" />
                  Consistência (7 dias)
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {activeDaysStreak}/7 dias ativos
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {last7Days.map((day) => (
                  <div
                    key={day.key}
                    title={`${day.count} questões`}
                    className={cn(
                      "flex flex-col items-center justify-center py-1.5 rounded-lg border text-[10px] font-mono",
                      day.hitGoal
                        ? "border-primary bg-primary/15 text-primary font-semibold"
                        : day.count > 0
                          ? "border-primary/40 bg-primary/5 text-foreground"
                          : "border-border bg-secondary/30 text-muted-foreground",
                      day.isToday && "ring-1 ring-primary/60",
                    )}
                  >
                    <span>{day.weekday}</span>
                    <span className="text-[9px] tabular-nums">{day.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3 Atalhos rápidos */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => navigate("practice", "questions")}
              className="rounded-xl border border-border bg-card hover:border-primary/50 p-3.5 text-left transition-colors group"
            >
              <Shuffle className="w-4 h-4 text-primary mb-1.5" />
              <div className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                Praticar Aleatório
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                Questões oficiais
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate("simulados", "custom")}
              className="rounded-xl border border-border bg-card hover:border-primary/50 p-3.5 text-left transition-colors group"
            >
              <FileText className="w-4 h-4 text-primary mb-1.5" />
              <div className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                Novo Simulado
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                Caderno paginado
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate("practice", "review")}
              className="rounded-xl border border-border bg-card hover:border-primary/50 p-3.5 text-left transition-colors group"
            >
              <Repeat className="w-4 h-4 text-primary mb-1.5" />
              <div className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                Revisar Pendentes
              </div>
              <div className="text-[11px] text-muted-foreground font-mono">
                {dashboard.dueCount} na fila SM-2
              </div>
            </button>
          </div>
        </section>

        {/* COLUNA LATERAL (5 cols — Resumo Estratégico) */}
        <aside className="lg:col-span-5 flex flex-col justify-between gap-4 min-h-0">
          {/* Domínio por Área */}
          <div className="flex-1 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Domínio por Área
              </h2>
              <button
                type="button"
                onClick={() => navigate("account", "history")}
                className="text-xs text-primary hover:underline"
              >
                Ver histórico
              </button>
            </div>

            <div className="space-y-3">
              {areaStats.map((area) => (
                <div key={area.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      <span className="font-mono text-primary mr-1.5">
                        {area.short}
                      </span>
                      {area.label}
                    </span>
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {area.historyScore !== null
                        ? `${area.historyScore} / ${area.targetScore}`
                        : area.accuracy !== null
                          ? `${area.accuracy}% acerto`
                          : `Meta ${area.targetScore}`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${area.progressPct}%` }}
                    />
                  </div>
                </div>
              ))}

              {/* Redação */}
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    <span className="font-mono text-primary mr-1.5">RED</span>
                    Redação INEP
                  </span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {latestEssay !== null
                      ? `${latestEssay} / ${profile.target_score_essay ?? 900}`
                      : `Meta ${profile.target_score_essay ?? 900}`}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{
                      width: `${
                        latestEssay !== null
                          ? Math.min(
                              100,
                              Math.round(
                                (latestEssay /
                                  Math.max(1, profile.target_score_essay ?? 900)) *
                                  100,
                              ),
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Termômetro de Ingresso Resumido */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-primary" />
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  Termômetro de Ingresso
                </h2>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {admissionSummary.isUsingTargets ? "Com suas metas" : "Com sua última nota"}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2 rounded-lg border border-border bg-secondary/25 px-3.5 py-2.5">
              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                  {admissionSummary.aboveCount}
                  <span className="text-xs font-normal text-muted-foreground ml-1">
                    / {admissionSummary.totalCourses} cursos
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Acima da nota de corte no catálogo
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
            </div>

            {admissionSummary.targetMatch && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between font-medium text-foreground">
                  <span className="truncate">
                    {admissionSummary.targetMatch.course.course_name} ·{" "}
                    {admissionSummary.targetMatch.course.institution_sigla} (
                    {admissionSummary.targetMatch.course.uf})
                  </span>
                  <span className="font-mono text-primary shrink-0 ml-2">
                    {admissionSummary.targetMatch.delta >= 0 ? "+" : ""}
                    {admissionSummary.targetMatch.delta.toFixed(1)} pts
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground font-mono">
                  Sua média ponderada:{" "}
                  {admissionSummary.targetMatch.weightedScore.toFixed(1)} · Corte:{" "}
                  {admissionSummary.targetMatch.cutoffScore.toFixed(1)}
                </div>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => navigate("account", "admission")}
            >
              Abrir Simulador de Ingresso
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
