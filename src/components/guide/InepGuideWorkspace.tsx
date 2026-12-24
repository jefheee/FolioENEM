"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Compass,
  ExternalLink,
  HelpCircle,
  Search,
} from "lucide-react";
import { INEP_OFFICIAL_LINKS } from "@/lib/inep-links";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface InepOfficialInfoRow {
  id: string;
  slug: string;
  section: "cronograma" | "orientacoes" | "faq" | "links" | string;
  category: string;
  title: string;
  summary: string | null;
  content_json: Record<string, unknown> | null;
  display_order: number;
  is_active: boolean;
  source_url: string | null;
  last_verified_at?: string | null;
}

const FALLBACK_CRONOGRAMA: InepOfficialInfoRow[] = [
  {
    id: "fallback-crono-1",
    slug: "cronograma-enem-2026-resultado",
    section: "cronograma",
    category: "Ciclo ENEM 2026",
    title: "Divulgação das Notas Oficiais ENEM 2026",
    summary:
      "Publicação dos resultados individuais na Página do Participante e abertura do boletim oficial.",
    content_json: {
      cycle: "ENEM 2026",
      status: "confirmado",
      dateLabel: "18/01/2027",
      details:
        "Notas das 4 áreas (LC, CH, CN, MT) e da Redação disponíveis na Página do Participante.",
    },
    display_order: 10,
    is_active: true,
    source_url: "https://enem.inep.gov.br/participante/#!/",
  },
  {
    id: "fallback-crono-2",
    slug: "cronograma-enem-2026-vista",
    section: "cronograma",
    category: "Ciclo ENEM 2026",
    title: "Vista Pedagógica da Redação e Notas de Treineiros",
    summary:
      "Liberação da folha digitalizada, espelho C1–C5 e boletim para treineiros.",
    content_json: {
      cycle: "ENEM 2026",
      status: "confirmado",
      dateLabel: "Março/2027",
      details:
        "Consulte na Página do Participante e importe seus dados no Histórico do Fólio.",
    },
    display_order: 20,
    is_active: true,
    source_url: "https://enem.inep.gov.br/participante/#!/",
  },
  {
    id: "fallback-crono-3",
    slug: "cronograma-acesso-unico-2027",
    section: "cronograma",
    category: "Ciclo ENEM 2026",
    title: "Inscrições SiSU, ProUni e FIES 2027.1",
    summary:
      "Janelas oficiais do Acesso Único MEC usando a nota do ENEM 2026.",
    content_json: {
      cycle: "ENEM 2026",
      status: "previsto",
      dateLabel: "Jan–Fev/2027",
      details:
        "Simule suas chances antecipadamente no Simulador de Ingresso do Fólio.",
    },
    display_order: 30,
    is_active: true,
    source_url: "https://acessounico.mec.gov.br/",
  },
  {
    id: "fallback-crono-4",
    slug: "cronograma-enem-2027-previsao",
    section: "cronograma",
    category: "Ciclo ENEM 2027",
    title: "Previsão de Isenção, Edital e Inscrições ENEM 2027",
    summary:
      "Abertura tradicional do calendário oficial do INEP para o ciclo 2027.",
    content_json: {
      cycle: "ENEM 2027",
      status: "previsto",
      dateLabel: "Março–Maio/2027",
      details:
        "Solicitação de isenção da taxa em março/abril, publicação do edital e inscrições em maio.",
    },
    display_order: 40,
    is_active: true,
    source_url:
      "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/orientacoes",
  },
];

const FALLBACK_ORIENTACOES: Record<"antes" | "no_dia" | "depois", string[]> = {
  antes: [
    "Conferir o Cartão de Confirmação de Inscrição na Página do Participante (local de prova, sala e língua estrangeira).",
    "Separar documento oficial com foto válido (RG, CNH, Passaporte, e-Título com foto ou CIN).",
    "Preparar 2 ou mais canetas esferográficas de tinta preta em material transparente.",
    "Levar lanche leve em embalagem transparente e garrafa de água sem rótulo.",
  ],
  no_dia: [
    "Portões abrem às 12h e fecham pontualmente às 13h (horário de Brasília).",
    "Início das provas às 13h30; saída sem caderno após 15h30 e com caderno nos últimos 30 minutos.",
    "Guardar celular desligado e aparelhos eletrônicos no envelope porta-objetos lacrado antes de entrar na sala.",
  ],
  depois: [
    "Conferir o gabarito oficial e o caderno de questões publicados pelo INEP.",
    "Acompanhar a divulgação das notas em 18/01/2027 na Página do Participante.",
    "Usar a nota no Acesso Único (SiSU, ProUni, FIES) e vestibulares estaduais como a UDESC.",
  ],
};

const FALLBACK_FAQS: InepOfficialInfoRow[] = [
  {
    id: "fallback-faq-1",
    slug: "faq-isencao",
    section: "faq",
    category: "Inscrição e Isenção",
    title: "Quem tem direito à isenção da taxa de inscrição do ENEM?",
    summary: "Regras oficiais de gratuidade previstas em edital.",
    content_json: {
      answer:
        "Têm direito à isenção: concluintes do ensino médio em escola pública; quem cursou todo o ensino médio em escola pública ou como bolsista integral em privada com renda per capita de até 1,5 salário mínimo; e inscritos no CadÚnico.",
    },
    display_order: 10,
    is_active: true,
    source_url:
      "https://www.gov.br/inep/pt-br/acesso-a-informacao/perguntas-frequentes/exame-nacional-do-ensino-medio-enem",
  },
  {
    id: "fallback-faq-2",
    slug: "faq-tri",
    section: "faq",
    category: "Avaliação e Notas",
    title: "Como a TRI (Teoria de Resposta ao Item) calcula a nota?",
    summary: "Coerência pedagógica entre acertos fáceis, médios e difíceis.",
    content_json: {
      answer:
        "A TRI avalia não apenas a quantidade de acertos, mas a coerência do padrão de respostas conforme dificuldade, discriminação e probabilidade de acerto ao acaso.",
    },
    display_order: 20,
    is_active: true,
    source_url:
      "https://www.gov.br/inep/pt-br/acesso-a-informacao/perguntas-frequentes/exame-nacional-do-ensino-medio-enem",
  },
];

function getStringField(
  obj: Record<string, unknown> | null | undefined,
  key: string,
): string {
  const val = obj?.[key];
  return typeof val === "string" ? val : "";
}

function getStringArrayField(
  obj: Record<string, unknown> | null | undefined,
  key: string,
): string[] {
  const val = obj?.[key];
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string");
}

export function InepGuideWorkspace({
  items,
}: {
  items: InepOfficialInfoRow[];
}) {
  const [faqQuery, setFaqQuery] = useState("");
  const [faqCategory, setFaqCategory] = useState<string>("todas");

  const cronogramaItems = useMemo(() => {
    const dbRows = items.filter((i) => i.section === "cronograma");
    return dbRows.length > 0 ? dbRows : FALLBACK_CRONOGRAMA;
  }, [items]);

  const orientacoesByPhase = useMemo(() => {
    const dbRows = items.filter((i) => i.section === "orientacoes");
    const getPhase = (phase: "antes" | "no_dia" | "depois") => {
      const match = dbRows.find((r) => r.category === phase);
      const list = getStringArrayField(match?.content_json, "items");
      return {
        title:
          match?.title ??
          (phase === "antes"
            ? "Antes do Exame"
            : phase === "no_dia"
              ? "No Dia do Exame"
              : "Depois do Exame"),
        summary: match?.summary ?? null,
        items: list.length > 0 ? list : FALLBACK_ORIENTACOES[phase],
        sourceUrl: match?.source_url ?? null,
      };
    };
    return {
      antes: getPhase("antes"),
      no_dia: getPhase("no_dia"),
      depois: getPhase("depois"),
    };
  }, [items]);

  const faqItems = useMemo(() => {
    const dbRows = items.filter((i) => i.section === "faq");
    return dbRows.length > 0 ? dbRows : FALLBACK_FAQS;
  }, [items]);

  const faqCategories = useMemo(() => {
    const cats = Array.from(new Set(faqItems.map((f) => f.category))).filter(
      Boolean,
    );
    return ["todas", ...cats];
  }, [faqItems]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return faqItems.filter((item) => {
      if (faqCategory !== "todas" && item.category !== faqCategory) {
        return false;
      }
      if (!q) return true;
      const answer = getStringField(item.content_json, "answer");
      return (
        item.title.toLowerCase().includes(q) ||
        (item.summary ?? "").toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        answer.toLowerCase().includes(q)
      );
    });
  }, [faqItems, faqCategory, faqQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Cabeçalho Editorial */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-primary" />
            Central Oficial ENEM · INEP & MEC
          </p>
          <h1 className="font-serif text-3xl font-medium text-foreground">
            Guia Oficial do Participante
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Cronograma consolidado (ENEM 2026 e previsão 2027), orientações
            práticas de prova, perguntas frequentes pesquisáveis e atalhos
            diretos para os portais oficiais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/ingresso"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Simulador de Ingresso
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Link>
          <a
            href="https://enem.inep.gov.br/participante/#!/"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ size: "sm" })}
          >
            Página do Participante
            <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
          </a>
        </div>
      </header>

      {/* 1. Linha do Tempo / Cronograma Oficial */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-medium text-foreground flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-primary" />
              Linha do Tempo e Cronograma Oficial
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Marcos do ENEM 2026 (resultados e Acesso Único 2027.1) e previsão
              para o ciclo ENEM 2027.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cronogramaItems.map((item) => {
            const dateLabel = getStringField(item.content_json, "dateLabel");
            const cycle =
              getStringField(item.content_json, "cycle") || item.category;
            const status = getStringField(item.content_json, "status");
            const details = getStringField(item.content_json, "details");
            const isConfirmed = status.toLowerCase() === "confirmado";

            return (
              <div
                key={item.id}
                className="border border-border rounded-lg p-4 bg-card flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                      {cycle}
                    </span>
                    {status && (
                      <span
                        className={cn(
                          "font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border",
                          isConfirmed
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {status}
                      </span>
                    )}
                  </div>

                  {dateLabel && (
                    <div className="font-mono text-lg font-semibold text-primary tabular-nums">
                      {dateLabel}
                    </div>
                  )}

                  <h3 className="text-sm font-medium text-foreground leading-snug">
                    {item.title}
                  </h3>

                  {item.summary && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {item.summary}
                    </p>
                  )}

                  {details && (
                    <p className="text-xs text-foreground/85 leading-relaxed border-t border-border/60 pt-2">
                      {details}
                    </p>
                  )}
                </div>

                {item.source_url && (
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:underline pt-1"
                  >
                    Fonte oficial
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Orientações Práticas (Antes, No Dia, Depois) */}
      <section className="border border-border rounded-xl p-5 sm:p-6 bg-card space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-medium text-foreground flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-primary" />
            Orientações Práticas do Exame
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Checklist oficial do INEP organizado por etapa da sua jornada.
          </p>
        </div>

        <Tabs defaultValue="antes" className="space-y-4">
          <TabsList className="flex flex-wrap h-auto gap-1">
            <TabsTrigger value="antes">Antes do Exame</TabsTrigger>
            <TabsTrigger value="no_dia">No Dia do Exame</TabsTrigger>
            <TabsTrigger value="depois">Depois do Exame</TabsTrigger>
          </TabsList>

          {(["antes", "no_dia", "depois"] as const).map((phase) => {
            const block = orientacoesByPhase[phase];
            return (
              <TabsContent key={phase} value={phase} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-foreground">
                      {block.title}
                    </h3>
                    {block.summary && (
                      <p className="text-xs text-muted-foreground">
                        {block.summary}
                      </p>
                    )}
                  </div>
                  {block.sourceUrl && (
                    <a
                      href={block.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:underline"
                    >
                      Orientações INEP
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <ul className="grid sm:grid-cols-2 gap-2.5">
                  {block.items.map((text, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 border border-border rounded-lg p-3 bg-background/60 text-xs text-foreground leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </TabsContent>
            );
          })}
        </Tabs>
      </section>

      {/* 3. FAQ Oficial Pesquisável */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-medium text-foreground flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-primary" />
              Perguntas Frequentes (FAQ Oficial)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Busque por isenção, Pé-de-Meia, TRI, nota zero na redação, vista
              pedagógica, treineiros e regras do dia.
            </p>
          </div>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {filteredFaqs.length} de {faqItems.length} perguntas
          </span>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Buscar no FAQ (ex: isenção, Pé-de-Meia, TRI, redação, vista)..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {faqCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCategory(cat)}
                className={cn(
                  "px-2.5 py-1.5 rounded-md border text-xs transition",
                  faqCategory === cat
                    ? "border-primary bg-primary/15 text-foreground font-medium"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {cat === "todas" ? "Todas as categorias" : cat}
              </button>
            ))}
          </div>
        </div>

        {filteredFaqs.length === 0 ? (
          <div className="border border-border rounded-lg p-6 bg-card text-center text-xs text-muted-foreground">
            Nenhuma pergunta encontrada para &ldquo;{faqQuery}&rdquo;. Tente outro
            termo ou limpe o filtro de categoria.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {filteredFaqs.map((faq) => {
              const answer = getStringField(faq.content_json, "answer");
              return (
                <article
                  key={faq.id}
                  className="border border-border rounded-lg p-4 bg-card space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                        {faq.category}
                      </span>
                      {faq.source_url && (
                        <a
                          href={faq.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono text-muted-foreground hover:text-primary inline-flex items-center gap-0.5"
                        >
                          INEP
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <h3 className="text-sm font-medium text-foreground leading-snug">
                      {faq.title}
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {answer || faq.summary}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Biblioteca de Links Oficiais */}
      <section className="border-t border-border pt-8 space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-medium text-foreground">
            Biblioteca de Portais Oficiais
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Os 7 endereços oficiais verificados do INEP e do Acesso Único MEC.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {INEP_OFFICIAL_LINKS.map((link) => (
            <a
              key={link.title}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group border border-border rounded-lg p-4 bg-card hover:border-primary/50 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors leading-snug">
                    {link.title}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary shrink-0 mt-0.5 transition-colors" />
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {link.description}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                <span className="text-[10px] text-muted-foreground">
                  {link.category}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                  {link.domain}
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
