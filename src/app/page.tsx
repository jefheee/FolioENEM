import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { GoogleSignInButton } from "@/components/shared/GoogleSignInButton";
import { LandingPreview } from "@/components/landing/LandingPreview";
import { buttonVariants } from "@/components/ui/button";

interface CatalogStats {
  questions_count: number;
  exams_count: number;
  flashcards_count: number;
  formulas_count: number;
  essay_themes_count: number;
  reference_essays_count: number;
}

const INEP_OFFICIAL_LINKS = [
  {
    title: "Página do Participante",
    description: "Notas, cartão de confirmação, folha de redação e vista pedagógica",
    href: "https://enem.inep.gov.br/participante/#!/",
  },
  {
    title: "Provas e Gabaritos",
    description: "Cadernos oficiais e gabaritos definitivos publicados pelo INEP",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos",
  },
  {
    title: "Cartilha da Redação",
    description: "Critérios oficiais das cinco competências e redações de referência",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
  },
  {
    title: "Editais e Cronograma",
    description: "Datas de inscrição, aplicação, reaplicação e divulgação de resultados",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
  },
  {
    title: "Use sua Nota — SISU/ProUni/FIES",
    description: "Programas oficiais de acesso ao ensino superior com a nota do ENEM",
    href: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem",
  },
] as const;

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
    return {
      questions_count: Number(row.questions_count ?? 0),
      exams_count: Number(row.exams_count ?? 0),
      flashcards_count: Number(row.flashcards_count ?? 0),
      formulas_count: Number(row.formulas_count ?? 0),
      essay_themes_count: Number(row.essay_themes_count ?? 0),
      reference_essays_count: Number(row.reference_essays_count ?? 0),
    };
  }

  // Fallback seguro para queries diretas caso a RPC esteja indisponível
  const [q, e, f, fm, et, re] = await Promise.all([
    supabase.from("questions").select("*", { count: "exact", head: true }),
    supabase.from("exams").select("*", { count: "exact", head: true }),
    supabase.from("flashcards").select("*", { count: "exact", head: true }),
    supabase.from("formulas").select("*", { count: "exact", head: true }),
    supabase.from("essay_themes").select("*", { count: "exact", head: true }),
    supabase
      .from("reference_essays")
      .select("*", { count: "exact", head: true }),
  ]);

  return {
    questions_count: q.count ?? 0,
    exams_count: e.count ?? 0,
    flashcards_count: f.count ?? 0,
    formulas_count: fm.count ?? 0,
    essay_themes_count: et.count ?? 0,
    reference_essays_count: re.count ?? 0,
  };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const params = await searchParams;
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
      label: "Flashcards do acervo",
      detail: "Revisão espaçada SM-2",
    },
    {
      value: stats.formulas_count.toLocaleString("pt-BR"),
      label: "Fórmulas em KaTeX",
      detail: "Vinculadas às questões",
    },
    {
      value: `${stats.essay_themes_count.toLocaleString("pt-BR")} / ${stats.reference_essays_count.toLocaleString("pt-BR")}`,
      label: "Temas & Redações 1000",
      detail: "Rubrica Cartilha INEP 2025",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Header minimalista */}
      <header className="border-b border-border/80">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="font-serif text-2xl font-medium tracking-tight text-foreground hover:opacity-90 transition-opacity"
          >
            Fólio
          </Link>

          <nav className="flex items-center gap-5">
            <a
              href="#acervo"
              className="hidden sm:inline text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Acervo
            </a>
            <a
              href="#pilares"
              className="hidden sm:inline text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Como funciona
            </a>
            <a
              href="#atalhos-inep"
              className="hidden md:inline text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Portal INEP
            </a>

            {user ? (
              <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
                Ir para o Painel
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Link>
            ) : (
              <GoogleSignInButton size="sm" />
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-12 sm:py-20 space-y-20">
        {params.auth === "required" && !user && (
          <div className="border border-primary/40 bg-primary/10 rounded-lg px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-4">
            <span>
              Entre com sua conta Google para acessar o painel de estudos,
              histórico do participante, simulados e revisão espaçada.
            </span>
            <GoogleSignInButton size="sm" />
          </div>
        )}

        {/* Hero Editorial */}
        <section className="space-y-12">
          <div className="max-w-3xl space-y-6">
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] font-medium leading-[1.06] tracking-tight text-foreground">
              Estudo editorial para o ENEM, sem ruído e com rigor de caderno
              oficial.
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
              Acervo oficial de 2009 a 2026 (Regular, PPL e Digital), simulados
              em duas colunas com Modo Papel, histórico das suas edições com
              Vista Pedagógica C1–C5 e folha oficial de redação de 30 linhas —
              tudo funcional sem depender de IA.
            </p>
            <div className="pt-1">
              {user ? (
                <Link
                  href="/dashboard"
                  className={buttonVariants({ size: "lg", className: "px-5 h-10" })}
                >
                  Continuar estudos
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Link>
              ) : (
                <GoogleSignInButton size="lg" className="px-5 h-10" />
              )}
            </div>
          </div>

          {/* Grade editorial de métricas reais do acervo */}
          <div
            id="acervo"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border border-border rounded-xl bg-card divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden"
          >
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="p-4 sm:p-5 flex flex-col justify-between gap-2"
              >
                <div className="font-mono text-2xl sm:text-[26px] font-semibold tabular-nums tracking-tight text-foreground">
                  {metric.value}
                </div>
                <div>
                  <div className="text-xs font-medium text-foreground">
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

        {/* Seção Interativa dos 4 Pilares Reais */}
        <section id="pilares" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight">
                Quatro pilares construídos sobre a prova real
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Explore cada etapa da rotina no Fólio. O núcleo pedagógico roda
                integralmente sobre o acervo oficial e o seu histórico — com IA
                apenas como camada complementar opcional.
              </p>
            </div>
            <span className="font-mono text-xs text-muted-foreground shrink-0">
              Prévia interativa
            </span>
          </div>

          <LandingPreview />
        </section>

        {/* Atalhos Oficiais do INEP */}
        <section
          id="atalhos-inep"
          className="border-t border-border pt-12 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-medium tracking-tight">
                Atalhos oficiais do INEP
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Acesso direto às fontes oficiais do exame para consultar notas,
                cadernos, cartilha e cronograma.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {INEP_OFFICIAL_LINKS.map((item) => (
              <a
                key={item.title}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group border border-border rounded-lg p-4 bg-card hover:border-primary/50 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors leading-snug">
                      {item.title}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary shrink-0 mt-0.5 transition-colors" />
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  inep.gov.br
                </span>
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-6 px-5 mt-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="font-serif text-sm text-foreground">Fólio</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/dashboard" className="hover:text-foreground transition-colors">
              Painel
            </Link>
            <Link href="/historico" className="hover:text-foreground transition-colors">
              Histórico
            </Link>
            <Link href="/simulados" className="hover:text-foreground transition-colors">
              Simulados
            </Link>
            <Link href="/redacao" className="hover:text-foreground transition-colors">
              Redação
            </Link>
            <Link href="/formulas" className="hover:text-foreground transition-colors">
              Fórmulas
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
