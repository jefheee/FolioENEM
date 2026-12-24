import Link from "next/link";
import { ArrowRight, ExternalLink, Layers, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { GoogleSignInButton } from "@/components/shared/GoogleSignInButton";
import { LandingPreview } from "@/components/landing/LandingPreview";
import { buttonVariants } from "@/components/ui/button";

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
    { count: questionsCount },
    { count: examsCount },
    { count: formulasCount },
    { count: flashcardsCount },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("questions").select("*", { count: "exact", head: true }),
    supabase.from("exams").select("*", { count: "exact", head: true }),
    supabase.from("formulas").select("*", { count: "exact", head: true }),
    supabase.from("flashcards").select("*", { count: "exact", head: true }),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-serif text-2xl font-medium tracking-tight">
              Fólio
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 rounded border border-border text-muted-foreground">
              ENEM 2009–2026
            </span>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition"
            >
              Provas oficiais INEP
              <ExternalLink className="w-3 h-3" />
            </a>

            {user ? (
              <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
                Ir para o Painel
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Link>
            ) : (
              <GoogleSignInButton size="sm" />
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-12 sm:py-16 space-y-16">
        {params.auth === "required" && !user && (
          <div className="border border-primary/40 bg-primary/10 rounded-md px-4 py-3 text-sm flex items-center justify-between gap-4">
            <span>
              Entre com sua conta Google para acessar o painel de estudos, simulados e
              revisão espaçada.
            </span>
            <GoogleSignInButton size="sm" />
          </div>
        )}

        <section className="grid lg:grid-cols-12 gap-10 items-end">
          <div className="lg:col-span-8 space-y-5">
            <p className="font-mono text-xs uppercase tracking-widest text-primary">
              Preparação de Alto Nível · ENEM 2027
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-medium leading-[1.08] tracking-tight">
              Estudo editorial para o ENEM, sem ruído e com rigor de banca.
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
              Acervo oficial de 2009 a 2026 (Regular, PPL e Digital), simulados
              em duas colunas no padrão do caderno impresso, estimativa TRI,
              Professor IA em cache global e corretor de redação calibrado pela
              Cartilha INEP 2025.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              {user ? (
                <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
                  Continuar estudos
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
              ) : (
                <GoogleSignInButton size="lg" />
              )}
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Acesso exclusivo via Conta Google · Dados isolados por usuário
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-2 gap-3 border border-border rounded-lg p-4 bg-card">
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">
                {(questionsCount ?? 0).toLocaleString("pt-BR")}
              </div>
              <div className="text-xs text-muted-foreground">Questões oficiais</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">
                {(examsCount ?? 0).toLocaleString("pt-BR")}
              </div>
              <div className="text-xs text-muted-foreground">Cadernos Dia 1/2</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">
                {(flashcardsCount ?? 0).toLocaleString("pt-BR")}
              </div>
              <div className="text-xs text-muted-foreground">Flashcards ativos</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">
                {(formulasCount ?? 0).toLocaleString("pt-BR")}
              </div>
              <div className="text-xs text-muted-foreground">Fórmulas com KaTeX</div>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-medium">
              Dois modos complementares de preparação
            </h2>
            <span className="font-mono text-xs text-muted-foreground hidden sm:inline">
              Prévia interativa
            </span>
          </div>
          <LandingPreview />
        </section>

        <section className="grid md:grid-cols-3 gap-5">
          {[
            {
              title: "Simulado Fiel ao Caderno",
              desc: "Layout em 2 colunas, escolha obrigatória de Inglês/Espanhol, risco de distratores, marca-texto, flag de revisão TRI e redação pautada integrada ao 1º Dia.",
            },
            {
              title: "Active Recall & Método Feynman",
              desc: "Registre seu nível de certeza antes do gabarito, classifique o motivo do erro e valide sua explicação com suas próprias palavras.",
            },
            {
              title: "Radar de Prioridades (Incidência × Fraqueza)",
              desc: "Cruza os assuntos que mais caíram nas últimas edições do ENEM com sua taxa de acerto recente para indicar exatamente o que estudar hoje.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="border border-border rounded-lg p-5 bg-card space-y-2"
            >
              <Layers className="w-4 h-4 text-primary" />
              <h3 className="font-serif text-lg font-medium">{card.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {card.desc}
              </p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-border py-6 px-5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Fólio · Plataforma de Estudo ENEM (2009–2026 Regular, PPL e Digital)
          </span>
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="hover:text-foreground">
              Painel
            </Link>
            <Link href="/simulados" className="hover:text-foreground">
              Simulados
            </Link>
            <Link href="/redacao" className="hover:text-foreground">
              Redação
            </Link>
            <Link href="/formulas" className="hover:text-foreground">
              Fórmulas
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
