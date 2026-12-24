import Link from "next/link";
import { ArrowRight, BookOpen, Flame, PenTool, Repeat, Target } from "lucide-react";
import { requireUser } from "@/lib/supabase/require-user";
import { computePriorityRadar } from "@/lib/pedagogy/mastery";
import { AREA_LABELS, type EnemArea } from "@/lib/pedagogy/taxonomy";
import { MasteryChart, type AreaStat } from "@/components/dashboard/MasteryChart";
import { buttonVariants } from "@/components/ui/button";

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireUser();
  const nowIso = new Date().toISOString();
  const sevenDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const [
    { data: answers },
    { count: dueCount },
    { count: gradedEssaysCount },
    { data: activeSim },
    { data: recentEssays },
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
      .select("total_score")
      .eq("user_id", user.id)
      .eq("status", "graded")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const list = answers ?? [];
  const totalAnswered = list.length;
  const totalCorrect = list.filter((a) => a.is_correct).length;
  const overallAccuracy =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  // Weekly consistency (7 days)
  const dayBuckets: { label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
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
    { area: string; discipline: string; topic: string; weight: number; total: number; correct: number }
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

  const radarItems = computePriorityRadar(
    Array.from(topicMap.values()).map((t) => ({
      area: t.area,
      discipline: t.discipline,
      topic: t.topic,
      incidenceWeight: t.weight,
      answered: t.total,
      accuracyPct: t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0,
    })),
  ).slice(0, 6);

  const avgEssay =
    recentEssays && recentEssays.length > 0
      ? Math.round(
          recentEssays.reduce((s, e) => s + Number(e.total_score ?? 0), 0) /
            recentEssays.length,
        )
      : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Painel de Preparação · ENEM {profile?.target_exam_year ?? 2027}
          </p>
          <h1 className="font-serif text-3xl font-medium">
            Olá, {profile?.full_name?.split(" ")[0] ?? "Estudante"}
          </h1>
          {profile?.target_course && (
            <p className="text-xs text-muted-foreground">
              Meta: {profile.target_course}
            </p>
          )}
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

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-border rounded-lg p-4 bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Meta de hoje</span>
            <Target className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums">
            {todayCount} / {dailyGoal}
          </div>
          <div className="text-[11px] text-muted-foreground">questões resolvidas hoje</div>
        </div>

        <div className="border border-border rounded-lg p-4 bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Aproveitamento geral</span>
            <BookOpen className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums">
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
          <div className="font-mono text-2xl font-semibold tabular-nums">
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
            <span>Redações corrigidas</span>
            <PenTool className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums">
            {avgEssay !== null ? `${avgEssay} pts` : `${gradedEssaysCount ?? 0}`}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {avgEssay !== null
              ? `média das últimas ${recentEssays?.length ?? 0}`
              : "nenhuma redação enviada ainda"}
          </div>
        </div>
      </div>

      {/* Consistência Semanal + Gráfico por Área */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-border rounded-lg p-5 bg-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-medium">
                Domínio por Área do Conhecimento
              </h2>
              <p className="text-xs text-muted-foreground">
                Taxa de acerto acumulada nas questões respondidas
              </p>
            </div>
          </div>
          <MasteryChart data={areaStats} />
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border text-center">
            {areaStats.map((s) => (
              <div key={s.area}>
                <div className="font-mono text-xs text-muted-foreground">{s.area}</div>
                <div className="font-mono text-xs font-medium tabular-nums">
                  {s.answered} q.
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 border border-border rounded-lg p-5 bg-card space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-medium">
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
                    className={`w-full h-20 rounded border flex items-end justify-center p-1.5 ${
                      hitGoal
                        ? "border-primary bg-primary/20"
                        : b.count > 0
                          ? "border-border bg-secondary"
                          : "border-border bg-background/50"
                    }`}
                  >
                    <span className="font-mono text-xs tabular-nums font-medium">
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

      {/* Radar de Prioridades */}
      <section className="border border-border rounded-lg p-5 bg-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-medium">
              Radar de Prioridades (Incidência × Fraqueza)
            </h2>
            <p className="text-xs text-muted-foreground">
              Assuntos de alta incidência no ENEM onde seu aproveitamento pode subir mais rápido
            </p>
          </div>
          <Link href="/estudar?sort=incidence" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Explorar mais cobrados
          </Link>
        </div>

        {radarItems.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground space-y-3">
            <p>
              Resolva algumas questões no modo Estudo Livre ou Simulado para gerar
              seu Radar de Prioridades personalizado.
            </p>
            <Link href="/estudar" className={buttonVariants({ size: "sm" })}>
              Resolver primeiras questões
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {radarItems.map((item) => (
              <Link
                key={`${item.area}-${item.topic}`}
                href={`/estudar?area=${encodeURIComponent(item.area)}&topic=${encodeURIComponent(item.topic)}`}
                className="border border-border rounded-md p-4 bg-background/50 hover:border-primary/60 transition space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                    {item.area} · {item.discipline}
                  </span>
                  <span className="font-mono text-xs text-primary font-semibold">
                    Peso {item.incidenceWeight.toFixed(1)}
                  </span>
                </div>
                <div className="font-medium text-sm">{item.topic}</div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Acerto: {item.accuracyPct}% ({item.answered} q.)</span>
                  <span className="text-foreground">Praticar →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
