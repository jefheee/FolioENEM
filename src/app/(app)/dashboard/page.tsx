import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  GraduationCap,
  History,
  PenTool,
  Repeat,
  SlidersHorizontal,
  Target,
  TrendingUp,
} from "lucide-react";
import { requireUser } from "@/lib/supabase/require-user";
import {
  computeDynamicPriorityRadar,
  computePersonalizationSummary,
  type ExamHistoryRow,
  type ProfilePersonalization,
} from "@/lib/pedagogy/personalization";
import { AREA_LABELS, type EnemArea } from "@/lib/pedagogy/taxonomy";
import { MasteryChart, type AreaStat } from "@/components/dashboard/MasteryChart";
import { OnboardingBanner } from "@/components/dashboard/OnboardingBanner";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SOURCE_LABELS: Record<
  "historico" | "diagnostico" | "autoavaliacao" | "padrao",
  string
> = {
  historico: "Calibrado pelo seu Histórico ENEM",
  diagnostico: "Calibrado pelo Mini-Simulado Diagnóstico",
  autoavaliacao: "Calibrado pela sua Autoavaliação",
  padrao: "Modo Padrão (Incidência INEP)",
};

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireUser();
  const now = new Date();
  const nowIso = now.toISOString();
  const nowMs = now.getTime();

  const [
    { data: answers },
    { count: dueCount },
    { count: gradedEssaysCount },
    { data: activeSim },
    { data: recentEssays },
    { data: examHistory },
    { data: completedSims },
    { data: cutoffCourses },
  ] = await Promise.all([
    supabase
      .from("user_answers")
      .select(
        "is_correct, answered_at, questions(area, discipline, topic, incidence_weight)",
      )
      .eq("user_id", user.id)
      .order("answered_at", { ascending: false })
      .limit(1500),
    supabase
      .from("review_queue")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .lte("next_review_at", nowIso),
    supabase
      .from("essays")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "graded"),
    supabase
      .from("simulations")
      .select("id, mode, remaining_seconds, started_at")
      .eq("user_id", user.id)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("essays")
      .select(
        "total_score, c1_score, c2_score, c3_score, c4_score, c5_score, evaluation_mode, created_at",
      )
      .eq("user_id", user.id)
      .eq("status", "graded")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("user_exam_history")
      .select("*")
      .eq("user_id", user.id)
      .order("year", { ascending: false }),
    supabase
      .from("simulations")
      .select("id, mode, raw_score, estimated_tri_score, finished_at, exams(title)")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .order("finished_at", { ascending: false })
      .limit(5),
    supabase
      .from("cutoff_courses")
      .select(
        "id, program, institution_sigla, institution_name, uf, course_name, modality_code, modality_label, weight_lc, weight_ch, weight_cn, weight_mt, weight_essay, min_lc, min_ch, min_cn, min_mt, min_essay, cutoff_score",
      ),
  ]);

  const list = answers ?? [];
  const totalAnswered = list.length;
  const totalCorrect = list.filter((a) => a.is_correct).length;
  const overallAccuracy =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  // Weekly consistency (7 days)
  const dayBuckets: { label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("pt-BR", { weekday: "short" }).slice(0, 3);
    const count = list.filter((a) => a.answered_at?.slice(0, 10) === key).length;
    dayBuckets.push({ label, count });
  }
  const todayCount = dayBuckets[6]?.count ?? 0;
  const dailyGoal = profile?.daily_goal_questions ?? 20;

  // Area mastery
  const areaAcc: Record<EnemArea, { total: number; correct: number }> = {
    LC: { total: 0, correct: 0 },
    CH: { total: 0, correct: 0 },
    CN: { total: 0, correct: 0 },
    MT: { total: 0, correct: 0 },
  };
  const topicMap = new Map<
    string,
    {
      area: string;
      discipline: string;
      topic: string;
      weight: number;
      total: number;
      correct: number;
    }
  >();

  for (const row of list) {
    const q = Array.isArray(row.questions) ? row.questions[0] : row.questions;
    if (!q) continue;
    const area = q.area as EnemArea;
    if (areaAcc[area]) {
      areaAcc[area].total += 1;
      if (row.is_correct) areaAcc[area].correct += 1;
    }
    if (q.topic && q.topic !== "Geral") {
      const k = `${q.area}::${q.discipline}::${q.topic}`;
      const prev = topicMap.get(k) ?? {
        area: q.area,
        discipline: q.discipline,
        topic: q.topic,
        weight: Number(q.incidence_weight ?? 1),
        total: 0,
        correct: 0,
      };
      prev.total += 1;
      if (row.is_correct) prev.correct += 1;
      topicMap.set(k, prev);
    }
  }

  const areaStats: AreaStat[] = (["LC", "CH", "CN", "MT"] as EnemArea[]).map((a) => ({
    area: a,
    label: AREA_LABELS[a].name,
    answered: areaAcc[a].total,
    accuracy:
      areaAcc[a].total > 0
        ? Math.round((areaAcc[a].correct / areaAcc[a].total) * 100)
        : 0,
  }));

  const hasCompletedDiagnostic = (completedSims ?? []).some(
    (s) => s.mode === "diagnostico",
  );

  const historyRows = (examHistory ?? []) as ExamHistoryRow[];
  const profilePersonalization = (profile ?? null) as ProfilePersonalization | null;

  const personalization = computePersonalizationSummary({
    profile: profilePersonalization,
    history: historyRows,
    areaStats: {
      LC: { answered: areaAcc.LC.total, correct: areaAcc.LC.correct },
      CH: { answered: areaAcc.CH.total, correct: areaAcc.CH.correct },
      CN: { answered: areaAcc.CN.total, correct: areaAcc.CN.correct },
      MT: { answered: areaAcc.MT.total, correct: areaAcc.MT.correct },
    },
    recentEssays: recentEssays ?? [],
    hasCompletedDiagnostic,
  });

  const radarItems = computeDynamicPriorityRadar(
    Array.from(topicMap.values()).map((t) => ({
      area: t.area,
      discipline: t.discipline,
      topic: t.topic,
      incidenceWeight: t.weight,
      answered: t.total,
      accuracyPct: t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0,
    })),
    personalization.priorityBoostByArea,
  ).slice(0, 6);

  const avgEssay =
    recentEssays && recentEssays.length > 0
      ? Math.round(
          recentEssays.reduce((s, e) => s + Number(e.total_score ?? 0), 0) /
            recentEssays.length,
        )
      : null;

  const latestHistory = personalization.latestHistory;
  const targetEssay = profilePersonalization?.target_score_essay ?? null;
  const latestEssayBaseline =
    latestHistory?.essay_score != null
      ? Number(latestHistory.essay_score)
      : avgEssay;

  const weakEssayAlerts = personalization.essayAlerts.filter(
    (a) => a.score < 160,
  );
  const showOnboardingBanner = profile?.onboarding_completed === false;

  // Termômetro de Ingresso (cutoff_courses + notas do usuário)
  const latestSimTri =
    completedSims && completedSims.length > 0 && completedSims[0].estimated_tri_score
      ? Number(completedSims[0].estimated_tri_score)
      : null;

  const userScoresForCutoff = (() => {
    const hasHistoryAreas =
      latestHistory &&
      latestHistory.lc_score != null &&
      latestHistory.ch_score != null &&
      latestHistory.cn_score != null &&
      latestHistory.mt_score != null;

    if (hasHistoryAreas) {
      return {
        lc: Number(latestHistory.lc_score),
        ch: Number(latestHistory.ch_score),
        cn: Number(latestHistory.cn_score),
        mt: Number(latestHistory.mt_score),
        essay: Number(latestHistory.essay_score ?? avgEssay ?? 600),
        sourceLabel: `Baseado no ENEM ${latestHistory.year}`,
      };
    }
    if (latestSimTri !== null) {
      return {
        lc: latestSimTri,
        ch: latestSimTri,
        cn: latestSimTri,
        mt: latestSimTri,
        essay: Number(avgEssay ?? 600),
        sourceLabel: "Baseado no último simulado + redação",
      };
    }
    return null;
  })();

  const allCutoffs = cutoffCourses ?? [];
  const evaluatedCutoffs = userScoresForCutoff
    ? allCutoffs.map((c) => {
        const wLc = Number(c.weight_lc ?? 1);
        const wCh = Number(c.weight_ch ?? 1);
        const wCn = Number(c.weight_cn ?? 1);
        const wMt = Number(c.weight_mt ?? 1);
        const wEssay = Number(c.weight_essay ?? 1);
        const totalW = wLc + wCh + wCn + wMt + wEssay || 5;
        const weighted =
          (userScoresForCutoff.lc * wLc +
            userScoresForCutoff.ch * wCh +
            userScoresForCutoff.cn * wCn +
            userScoresForCutoff.mt * wMt +
            userScoresForCutoff.essay * wEssay) /
          totalW;
        const meetsMin =
          userScoresForCutoff.lc >= Number(c.min_lc ?? 0) &&
          userScoresForCutoff.ch >= Number(c.min_ch ?? 0) &&
          userScoresForCutoff.cn >= Number(c.min_cn ?? 0) &&
          userScoresForCutoff.mt >= Number(c.min_mt ?? 0) &&
          userScoresForCutoff.essay >= Number(c.min_essay ?? 0);
        const cutoff = Number(c.cutoff_score ?? 0);
        const reached = meetsMin && weighted >= cutoff;
        return {
          ...c,
          weighted,
          cutoff,
          gap: cutoff - weighted,
          reached,
        };
      })
    : [];

  const reachedCutoffs = evaluatedCutoffs.filter((c) => c.reached);
  const topScReached = reachedCutoffs
    .filter((c) => c.uf === "SC")
    .sort((a, b) => b.cutoff - a.cutoff)[0];
  const closestSc = evaluatedCutoffs
    .filter((c) => c.uf === "SC")
    .sort((a, b) => a.gap - b.gap)[0];
  const topScMatch = topScReached ?? closestSc ?? null;

  const topBrReached = [...reachedCutoffs].sort((a, b) => b.cutoff - a.cutoff)[0];
  const closestBr = [...evaluatedCutoffs].sort((a, b) => a.gap - b.gap)[0];
  const topBrMatch = topBrReached ?? closestBr ?? null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {showOnboardingBanner && <OnboardingBanner />}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1.5">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Painel de Preparação · ENEM {profile?.target_exam_year ?? 2027}
          </p>
          <h1 className="font-serif text-3xl font-medium text-foreground">
            Olá, {profile?.full_name?.split(" ")[0] ?? "Estudante"}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {profile?.target_course && (
              <span>
                Meta: <strong className="text-foreground">{profile.target_course}</strong>
              </span>
            )}
            {profilePersonalization?.weekly_study_hours ? (
              <span className="font-mono">
                {profilePersonalization.weekly_study_hours}h/semana
              </span>
            ) : null}
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
              {SOURCE_LABELS[personalization.source]}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSim ? (
            <Link href={`/simulados/${activeSim.id}`} className={buttonVariants({ size: "sm" })}>
              Retomar simulado em andamento
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </Link>
          ) : (
            <Link href="/estudar" className={buttonVariants({ size: "sm" })}>
              Continuar estudando
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </Link>
          )}
          <Link href="/simulados" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Novo simulado
          </Link>
        </div>
      </div>

      {/* Weekly Focus Headline */}
      <div className="border border-border rounded-lg px-4 py-3 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start sm:items-center gap-2 text-foreground">
          <TrendingUp className="w-4 h-4 text-primary shrink-0 mt-0.5 sm:mt-0" />
          <span>{personalization.weeklyFocusHeadline}</span>
        </div>
        <Link
          href="/historico"
          className="font-mono text-[11px] text-primary hover:underline shrink-0"
        >
          Atualizar histórico →
        </Link>
      </div>

      {/* Termômetro de Ingresso */}
      <section className="border border-border rounded-lg p-5 bg-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-primary" />
              <h2 className="font-serif text-xl font-medium text-foreground">
                Termômetro de Ingresso (SiSU, ProUni, UDESC & Cotas)
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">
              {userScoresForCutoff
                ? `${userScoresForCutoff.sourceLabel} · Comparação ponderada em ${allCutoffs.length} cursos e modalidades`
                : `Importe seu boletim do ENEM ou conclua um simulado para cruzar sua nota com ${allCutoffs.length} cursos e modalidades`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/guia"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Guia INEP
            </Link>
            <Link
              href="/ingresso"
              className={buttonVariants({ size: "sm" })}
            >
              Simulador de Ingresso
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </Link>
          </div>
        </div>

        {userScoresForCutoff ? (
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="border border-border rounded-md p-3.5 bg-background/60 space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                Alcance atual
              </div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                {reachedCutoffs.length}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  de {allCutoffs.length} cursos
                </span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                com nota ponderada e mínimas atingidas
              </div>
            </div>

            <div className="border border-border rounded-md p-3.5 bg-background/60 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                <span>Destaque SC (UFSC/UDESC)</span>
                {topScMatch && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px]",
                      topScMatch.reached
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                    )}
                  >
                    {topScMatch.reached
                      ? "Alcançado"
                      : `Faltam ${Math.ceil(topScMatch.gap)} pts`}
                  </span>
                )}
              </div>
              {topScMatch ? (
                <>
                  <div className="text-sm font-medium text-foreground truncate">
                    {topScMatch.institution_sigla} · {topScMatch.course_name}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground">
                    Sua média {topScMatch.weighted.toFixed(1)} · Corte{" "}
                    {topScMatch.cutoff.toFixed(1)} ({topScMatch.modality_code})
                  </div>
                </>
              ) : (
                <div className="text-xs text-muted-foreground">
                  Sem registros de SC no catálogo
                </div>
              )}
            </div>

            <div className="border border-border rounded-md p-3.5 bg-background/60 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                <span>Melhor alcance Brasil</span>
                {topBrMatch && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px]",
                      topBrMatch.reached
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                    )}
                  >
                    {topBrMatch.reached
                      ? "Alcançado"
                      : `Faltam ${Math.ceil(topBrMatch.gap)} pts`}
                  </span>
                )}
              </div>
              {topBrMatch ? (
                <>
                  <div className="text-sm font-medium text-foreground truncate">
                    {topBrMatch.institution_sigla} ({topBrMatch.uf}) ·{" "}
                    {topBrMatch.course_name}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground">
                    Sua média {topBrMatch.weighted.toFixed(1)} · Corte{" "}
                    {topBrMatch.cutoff.toFixed(1)} ({topBrMatch.program.toUpperCase()})
                  </div>
                </>
              ) : (
                <div className="text-xs text-muted-foreground">
                  Nenhum curso avaliado ainda
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="border border-border rounded-md p-4 bg-background/60 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-muted-foreground">
              Você ainda não tem notas de áreas registradas. Lance seu histórico do
              ENEM ou simule suas notas manualmente no Simulador de Ingresso.
            </span>
            <Link
              href="/historico"
              className="font-mono text-primary hover:underline font-medium"
            >
              Importar notas do ENEM →
            </Link>
          </div>
        )}
      </section>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-border rounded-lg p-4 bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Meta de hoje</span>
            <Target className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {todayCount} / {dailyGoal}
          </div>
          <div className="text-[11px] text-muted-foreground">questões resolvidas hoje</div>
        </div>

        <div className="border border-border rounded-lg p-4 bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Aproveitamento geral</span>
            <BookOpen className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {overallAccuracy}%
          </div>
          <div className="text-[11px] text-muted-foreground">
            {totalCorrect} acertos em {totalAnswered} questões
          </div>
        </div>

        <div className="border border-border rounded-lg p-4 bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Fila de revisão</span>
            <Repeat className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {dueCount ?? 0}
          </div>
          <div className="text-[11px] text-muted-foreground">
            <Link href="/revisao" className="hover:underline text-primary">
              Revisar pendentes agora
            </Link>
          </div>
        </div>

        <div className="border border-border rounded-lg p-4 bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Redações avaliadas</span>
            <PenTool className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {avgEssay !== null ? `${avgEssay} pts` : `${gradedEssaysCount ?? 0}`}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {avgEssay !== null
              ? `média das últimas ${recentEssays?.length ?? 0}`
              : "use a autoavaliação guiada em Redação"}
          </div>
        </div>
      </div>

      {/* Evolução vs. Meta + Alertas de Redação C1-C5 */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 border border-border rounded-lg p-5 bg-card space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-medium text-foreground">
                Evolução vs. Meta por Área
              </h2>
              <p className="text-xs text-muted-foreground">
                {latestHistory
                  ? `Comparativo entre seu ENEM ${latestHistory.year}, metas do perfil e acertos no Fólio`
                  : "Defina suas metas no Perfil ou importe seu boletim do ENEM para acompanhar a evolução"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/historico"
                className={buttonVariants({ variant: "outline", size: "xs" })}
              >
                <History className="w-3 h-3 mr-1" />
                Histórico
              </Link>
              <Link
                href="/perfil"
                className={buttonVariants({ variant: "outline", size: "xs" })}
              >
                <SlidersHorizontal className="w-3 h-3 mr-1" />
                Metas
              </Link>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {personalization.areaRecommendations.map((rec) => {
              const hasGap = rec.gapToTarget !== null;
              const reachedGoal = hasGap && rec.gapToTarget! <= 0;
              return (
                <div
                  key={rec.area}
                  className="border border-border rounded-md p-3.5 bg-background/60 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {rec.area} · {rec.label}
                    </span>
                    <span
                      className={cn(
                        "font-mono text-[10px] px-1.5 py-0.5 rounded border",
                        rec.priorityWeight >= 1.2
                          ? "border-primary/50 bg-primary/15 text-primary font-semibold"
                          : "border-border bg-secondary text-muted-foreground",
                      )}
                    >
                      Prioridade ×{rec.priorityWeight.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs">
                    <div>
                      <span className="text-muted-foreground">Último ENEM: </span>
                      <span className="text-foreground font-semibold tabular-nums">
                        {rec.baselineScore !== null ? rec.baselineScore.toFixed(1) : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Meta: </span>
                      <span className="text-primary font-semibold tabular-nums">
                        {rec.targetScore !== null ? Math.round(rec.targetScore) : "—"}
                      </span>
                    </div>
                  </div>

                  {hasGap && (
                    <div
                      className={cn(
                        "font-mono text-[11px]",
                        reachedGoal
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-amber-800 dark:text-amber-300",
                      )}
                    >
                      {reachedGoal
                        ? "Meta alcançada no último ENEM"
                        : `Faltam +${Math.round(rec.gapToTarget!)} pts para a meta`}
                    </div>
                  )}

                  <p className="text-[11px] text-muted-foreground leading-snug">
                    {rec.reason}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Redação vs Meta + Simulados recentes */}
          <div className="border-t border-border pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
              <span className="text-muted-foreground">
                Redação:{" "}
                <strong className="text-foreground">
                  {latestEssayBaseline !== null ? `${Math.round(latestEssayBaseline)} pts` : "—"}
                </strong>
                {targetEssay ? (
                  <>
                    {" "}
                    / Meta <strong className="text-primary">{targetEssay}</strong>
                  </>
                ) : null}
              </span>
              {completedSims && completedSims.length > 0 && (
                <span className="text-muted-foreground">
                  Último simulado Fólio:{" "}
                  <strong className="text-foreground">
                    {completedSims[0].estimated_tri_score
                      ? `TRI ~${completedSims[0].estimated_tri_score}`
                      : `${completedSims[0].raw_score ?? 0} acertos`}
                  </strong>
                </span>
              )}
            </div>
            <Link href="/simulados" className="text-primary hover:underline font-medium">
              Ver simulados →
            </Link>
          </div>
        </section>

        {/* Alertas de Competências de Redação C1–C5 */}
        <section className="lg:col-span-5 border border-border rounded-lg p-5 bg-card space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-medium text-foreground">
                Competências de Redação (C1–C5)
              </h2>
              <p className="text-xs text-muted-foreground">
                Diagnóstico da Vista Pedagógica ou da sua última avaliação
              </p>
            </div>
            <PenTool className="w-4 h-4 text-primary shrink-0 mt-1" />
          </div>

          {personalization.essayAlerts.length === 0 ? (
            <div className="border border-border rounded-md p-4 bg-background/50 space-y-3 text-xs text-muted-foreground">
              <p>
                Nenhuma nota por competência (C1–C5) registrada ainda. Cole sua Vista
                Pedagógica em Histórico ou faça uma Autoavaliação Guiada em Redação.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link href="/historico" className={buttonVariants({ size: "xs", variant: "outline" })}>
                  Importar Vista Pedagógica
                </Link>
                <Link href="/redacao" className={buttonVariants({ size: "xs" })}>
                  Autoavaliação INEP 2025
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {weakEssayAlerts.length > 0 ? (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
                  <span>
                    <strong>Prioridade na Redação:</strong>{" "}
                    {weakEssayAlerts
                      .map((a) => `${a.key.toUpperCase()} (${a.score}/200)`)
                      .join(", ")}{" "}
                    estão abaixo de 160 pontos.
                  </span>
                </div>
              ) : (
                <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Todas as competências avaliadas estão em 160+ pontos!</span>
                </div>
              )}

              <div className="space-y-2">
                {personalization.essayAlerts.map((comp) => (
                  <div
                    key={comp.key}
                    className="flex items-center justify-between gap-2 border border-border rounded-md px-3 py-2 bg-background/50 text-xs"
                  >
                    <span className="text-foreground font-medium">{comp.label}</span>
                    <div className="flex items-center gap-2 font-mono">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] uppercase border",
                          comp.status === "critico"
                            ? "border-destructive/40 bg-destructive/10 text-destructive"
                            : comp.status === "atencao"
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                        )}
                      >
                        {comp.status === "critico"
                          ? "Prioridade alta"
                          : comp.status === "atencao"
                            ? "Reforçar"
                            : "Sólida"}
                      </span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {comp.score}/200
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-1 flex items-center justify-between text-xs">
                <Link href="/redacao" className="text-primary hover:underline font-medium">
                  Praticar no Estúdio de Redação →
                </Link>
                <Link href="/historico" className="text-muted-foreground hover:text-foreground">
                  Ver Vista Pedagógica
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Consistência Semanal + Gráfico por Área */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-border rounded-lg p-5 bg-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-medium text-foreground">
                Domínio por Área do Conhecimento
              </h2>
              <p className="text-xs text-muted-foreground">
                Taxa de acerto acumulada nas questões respondidas no Fólio
              </p>
            </div>
          </div>
          <MasteryChart data={areaStats} />
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border text-center">
            {areaStats.map((s) => (
              <div key={s.area}>
                <div className="font-mono text-xs text-muted-foreground">{s.area}</div>
                <div className="font-mono text-xs font-medium tabular-nums text-foreground">
                  {s.answered} q.
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 border border-border rounded-lg p-5 bg-card space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-medium text-foreground">
                Consistência Semanal
              </h2>
              <p className="text-xs text-muted-foreground">
                Volume diário nos últimos 7 dias
              </p>
            </div>
            <Flame className="w-4 h-4 text-primary" />
          </div>

          <div className="grid grid-cols-7 gap-2 pt-2">
            {dayBuckets.map((b, i) => {
              const hitGoal = b.count >= dailyGoal;
              return (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <div
                    className={cn(
                      "w-full h-20 rounded border flex items-end justify-center p-1.5",
                      hitGoal
                        ? "border-primary bg-primary/20"
                        : b.count > 0
                          ? "border-border bg-secondary"
                          : "border-border bg-background/60",
                    )}
                  >
                    <span className="font-mono text-xs tabular-nums font-medium text-foreground">
                      {b.count}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase text-muted-foreground">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="border-t border-border pt-4 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Prefere revisar fórmulas ou caderno de erros?
            </span>
            <Link href="/formulas" className="text-primary hover:underline font-medium">
              Abrir Fórmulas →
            </Link>
          </div>
        </div>
      </div>

      {/* Radar de Prioridades Dinâmico */}
      <section className="border border-border rounded-lg p-5 bg-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-medium text-foreground">
              Radar de Prioridades Dinâmico (Incidência × Fraqueza × Perfil)
            </h2>
            <p className="text-xs text-muted-foreground">
              Ponderado pelo seu histórico/diagnóstico/autoavaliação e taxa de acerto atual
            </p>
          </div>
          <Link href="/estudar?sort=incidence" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Explorar mais cobrados
          </Link>
        </div>

        {radarItems.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground space-y-3">
            <p>
              Resolva algumas questões no Estudo Livre ou faça o Mini-Simulado Diagnóstico
              para gerar seu Radar de Prioridades personalizado.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/estudar" className={buttonVariants({ size: "sm" })}>
                Resolver primeiras questões
              </Link>
              <Link href="/simulados" className={buttonVariants({ size: "sm", variant: "outline" })}>
                Mini-Simulado Diagnóstico
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {radarItems.map((item) => {
              const areaBoost =
                personalization.priorityBoostByArea[item.area as EnemArea] ?? 1;
              return (
                <Link
                  key={`${item.area}-${item.topic}`}
                  href={`/estudar?area=${encodeURIComponent(item.area)}&topic=${encodeURIComponent(item.topic)}`}
                  className="border border-border rounded-md p-4 bg-background/60 hover:border-primary/60 transition space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">
                      {item.area} · {item.discipline}
                    </span>
                    <span className="font-mono text-xs text-primary font-semibold">
                      Índice {item.priorityScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="font-medium text-sm text-foreground">{item.topic}</div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      Acerto: {item.accuracyPct}% ({item.answered} q.)
                      {areaBoost > 1.15 ? " · Área prioritária" : ""}
                    </span>
                    <span className="text-foreground font-medium">Praticar →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
