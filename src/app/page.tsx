import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { INEP_OFFICIAL_LINKS } from "@/lib/inep-links";
import { GoogleSignInButton } from "@/components/shared/GoogleSignInButton";
import { FolioWordmark } from "@/components/shared/FolioLogo";
import { LandingHeroShowcase } from "@/components/landing/LandingHeroShowcase";
import { LandingFaq } from "@/components/landing/LandingFaq";
import { buttonVariants } from "@/components/ui/button";

interface CatalogStats {
  questions_count: number;
  exams_count: number;
  flashcards_count: number;
  formulas_count: number;
  essay_themes_count: number;
  reference_essays_count: number;
  cutoff_courses_count: number;
}

async function fetchCatalogStats(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<CatalogStats> {
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "get_public_catalog_stats",
  );

  const row = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as
    | Partial<CatalogStats>
    | null
    | undefined;

  if (!rpcError && row && typeof row.questions_count === "number") {
    let cutoffCount = Number(row.cutoff_courses_count ?? 0);
    if (!cutoffCount) {
      const cc = await supabase
        .from("cutoff_courses")
        .select("*", { count: "exact", head: true });
      cutoffCount = cc.count ?? 0;
    }

    return {
      questions_count: Number(row.questions_count ?? 0),
      exams_count: Number(row.exams_count ?? 0),
      flashcards_count: Number(row.flashcards_count ?? 0),
      formulas_count: Number(row.formulas_count ?? 0),
      essay_themes_count: Number(row.essay_themes_count ?? 0),
      reference_essays_count: Number(row.reference_essays_count ?? 0),
      cutoff_courses_count: cutoffCount,
    };
  }

  const [q, e, f, fm, et, re, cc] = await Promise.all([
    supabase.from("questions").select("*", { count: "exact", head: true }),
    supabase.from("exams").select("*", { count: "exact", head: true }),
    supabase.from("flashcards").select("*", { count: "exact", head: true }),
    supabase.from("formulas").select("*", { count: "exact", head: true }),
    supabase.from("essay_themes").select("*", { count: "exact", head: true }),
    supabase.from("reference_essays").select("*", { count: "exact", head: true }),
    supabase.from("cutoff_courses").select("*", { count: "exact", head: true }),
  ]);

  return {
    questions_count: q.count ?? 0,
    exams_count: e.count ?? 0,
    flashcards_count: f.count ?? 0,
    formulas_count: fm.count ?? 0,
    essay_themes_count: et.count ?? 0,
    reference_essays_count: re.count ?? 0,
    cutoff_courses_count: cc.count ?? 0,
  };
}

const THREE_STEPS = [
  {
    step: "01",
    title: "Importe sua nota ou faça o diagnóstico",
    desc: "Suba o PDF do seu boletim do INEP ou responda a 7 perguntas rápidas para calibrar curso-alvo, pesos, UF e meta diária.",
  },
  {
    step: "02",
    title: "Pratique no ritmo do seu curso-alvo",
    desc: "Resolva questões oficiais filtradas por incidência e peso do seu curso, com revisão espaçada SM-2 e fórmulas KaTeX.",
  },
  {
    step: "03",
    title: "Treine no Caderno Oficial e acompanhe onde passa",
    desc: "Faça simulados no caderno paginado em 2 colunas, escreva redações de 30 linhas e compare sua nota no SiSU, ProUni e UDESC.",
  },
];

export default async function HomePage() {
  const supabase = await createClient();

  const [
    {
      data: { user },
    },
    stats,
  ] = await Promise.all([
    supabase.auth.getUser(),
    fetchCatalogStats(supabase),
  ]);

  const metrics = [
    {
      value: stats.questions_count.toLocaleString("pt-BR"),
      label: "Questões oficiais",
      detail: "Regular, PPL e Digital",
    },
    {
      value: stats.exams_count.toLocaleString("pt-BR"),
      label: "Cadernos completos",
      detail: "1º e 2º Dia integrados",
    },
    {
      value: stats.flashcards_count.toLocaleString("pt-BR"),
      label: "Flashcards SM-2",
      detail: "Revisão espaçada",
    },
    {
      value: stats.formulas_count.toLocaleString("pt-BR"),
      label: "Fórmulas KaTeX",
      detail: "Vinculadas às questões",
    },
    {
      value: `${stats.essay_themes_count.toLocaleString("pt-BR")} / ${stats.reference_essays_count.toLocaleString("pt-BR")}`,
      label: "Temas & Notas 1000",
      detail: "Rubrica Cartilha INEP",
    },
    {
      value: stats.cutoff_courses_count.toLocaleString("pt-BR"),
      label: "Cursos com corte",
      detail: "SiSU, ProUni e UDESC",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Header mínimo */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="hover:opacity-90 transition-opacity"
            aria-label="FólioENEM — Página inicial"
          >
            <FolioWordmark size="md" />
          </Link>

          {user ? (
            <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
              Ir para o Painel
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <GoogleSignInButton label="Entrar" size="sm" />
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-16 sm:py-24 space-y-28">
        {/* Hero Centralizado */}
        <section className="space-y-14">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary">
              <span className="size-2 rounded-full bg-[#00B517]" />
              Acervo Oficial 2009–2026 · 100% Sem Dependência de IA
            </div>
            <h1 className="font-heading text-4xl sm:text-5xl lg:text-[58px] font-bold leading-[1.06] tracking-tight text-foreground">
              Estudo editorial para o ENEM, calibrado pelo seu curso-alvo.
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Caderno Paginado fiel à prova impressa, revisão espaçada SM-2,
              folha oficial de redação de 30 linhas e Simulador de Ingresso —
              tudo no mesmo workspace.
            </p>
            <div className="pt-2 flex justify-center">
              {user ? (
                <Link
                  href="/dashboard"
                  className={buttonVariants({ size: "lg" })}
                >
                  Ir para o Painel
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <GoogleSignInButton label="Entrar com Google" size="lg" />
              )}
            </div>
          </div>

          {/* Mockup central interativo + 4 callouts conectados */}
          <LandingHeroShowcase />
        </section>

        {/* Faixa de acervo real (tipografia aberta + divisórias finas) */}
        <section id="acervo" className="pt-8 border-t border-border/70 space-y-8">
          <div className="text-center space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-primary">
              Acervo Oficial em Produção
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight">
              Tudo o que você precisa em um único workspace
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-border/70 border-y border-border/70">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="py-6 px-4 flex flex-col justify-between gap-2"
              >
                <div className="font-mono text-3xl font-bold tabular-nums tracking-tight text-foreground">
                  {metric.value}
                </div>
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    {metric.label}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {metric.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Trilha visual conectada em 3 passos */}
        <section id="trilha" className="pt-8 border-t border-border/70 space-y-10">
          <div className="max-w-2xl mx-auto text-center space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-primary">
              Como funciona
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight">
              Do diagnóstico inicial à aprovação em 3 passos
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8 divide-y md:divide-y-0 md:divide-x divide-border/70">
            {THREE_STEPS.map((item) => (
              <div
                key={item.step}
                className="pt-6 md:pt-0 md:pl-8 first:pt-0 first:pl-0 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-primary uppercase tracking-wider">
                    Passo {item.step}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-[#00B517]" />
                </div>
                <h3 className="font-heading text-lg font-semibold text-foreground leading-snug">
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ em acordeão limpo */}
        <section id="faq" className="max-w-3xl mx-auto w-full pt-8 border-t border-border/70 space-y-6">
          <div className="text-center space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-primary">
              Dúvidas frequentes
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight">
              Perguntas sobre o FólioENEM
            </h2>
          </div>

          <LandingFaq />
        </section>
      </main>

      {/* Rodapé discreto com os 7 links oficiais do INEP/MEC */}
      <footer className="border-t border-border bg-card/30 py-12 px-5">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FolioWordmark size="sm" />
              <span className="text-xs text-muted-foreground">
                · Fontes Oficiais INEP / MEC
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              Acesso direto aos portais oficiais do exame e programas de ingresso.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 pt-2 border-t border-border/60">
            {INEP_OFFICIAL_LINKS.map((item) => (
              <a
                key={item.title}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between gap-2 py-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <span className="truncate font-medium">{item.title}</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:text-primary" />
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
