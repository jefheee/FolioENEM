"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  Highlighter,
  Moon,
  PenTool,
  RotateCcw,
  Sparkles,
  Sun,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

type PreviewPillar = "caderno" | "estudo" | "historico" | "redacao" | "ingresso";

const PILLARS: {
  id: PreviewPillar;
  index: string;
  label: string;
  shortLabel: string;
  icon: typeof FileText;
}[] = [
  {
    id: "caderno",
    index: "01",
    label: "Caderno Paginado com Folheamento",
    shortLabel: "Caderno Paginado",
    icon: FileText,
  },
  {
    id: "estudo",
    index: "02",
    label: "Estudo Livre Sem IA",
    shortLabel: "Estudo Sem IA",
    icon: BookOpen,
  },
  {
    id: "historico",
    index: "03",
    label: "Evolução por Histórico",
    shortLabel: "Seu Histórico",
    icon: TrendingUp,
  },
  {
    id: "redacao",
    index: "04",
    label: "Redação em 30 Linhas",
    shortLabel: "Redação INEP",
    icon: PenTool,
  },
  {
    id: "ingresso",
    index: "05",
    label: "Simulador de Ingresso",
    shortLabel: "SiSU & UDESC",
    icon: GraduationCap,
  },
];

const SAMPLE_ALTERNATIVES = [
  { letter: "A", text: "35%" },
  { letter: "B", text: "40%" },
  { letter: "C", text: "45%" },
  { letter: "D", text: "50%" },
  { letter: "E", text: "75%" },
];

const HISTORY_SERIES = [
  { year: "2023", lc: 582, ch: 618, cn: 541, mt: 635, red: 760 },
  { year: "2024", lc: 628, ch: 664, cn: 602, mt: 718, red: 860 },
  { year: "2025", lc: 668, ch: 704, cn: 658, mt: 786, red: 920 },
];

const COMPETENCIES = [
  { code: "C1", label: "Norma culta", score: 160 },
  { code: "C2", label: "Tema e repertório", score: 200 },
  { code: "C3", label: "Projeto de texto", score: 120 },
  { code: "C4", label: "Coesão textual", score: 200 },
  { code: "C5", label: "Intervenção", score: 200 },
];

const INGRESSO_COURSES_PREVIEW: Record<
  string,
  {
    label: string;
    courses: {
      institution: string;
      course: string;
      program: string;
      cutoff: number;
      myScore: number;
    }[];
  }
> = {
  AC: {
    label: "Ampla Concorrência",
    courses: [
      {
        institution: "UDESC · Joinville (SC)",
        course: "Engenharia de Software",
        program: "Vestibular / SiSU",
        cutoff: 712.4,
        myScore: 738.6,
      },
      {
        institution: "UFSC · Florianópolis (SC)",
        course: "Ciência da Computação",
        program: "SiSU",
        cutoff: 758.2,
        myScore: 749.5,
      },
      {
        institution: "UFSC · Florianópolis (SC)",
        course: "Medicina",
        program: "SiSU",
        cutoff: 818.42,
        myScore: 744.1,
      },
    ],
  },
  L1: {
    label: "Cota L1 (Escola Pública + Renda)",
    courses: [
      {
        institution: "UDESC · Joinville (SC)",
        course: "Engenharia de Software",
        program: "Cotas EP + Renda",
        cutoff: 668.1,
        myScore: 738.6,
      },
      {
        institution: "UFSC · Florianópolis (SC)",
        course: "Ciência da Computação",
        program: "SiSU · L1",
        cutoff: 704.8,
        myScore: 749.5,
      },
      {
        institution: "UFSC · Florianópolis (SC)",
        course: "Medicina",
        program: "SiSU · L1",
        cutoff: 772.3,
        myScore: 744.1,
      },
    ],
  },
  PROUNI: {
    label: "ProUni (Bolsa Integral 100%)",
    courses: [
      {
        institution: "PUCRS · Porto Alegre (RS)",
        course: "Engenharia de Software",
        program: "ProUni 100%",
        cutoff: 642.5,
        myScore: 732.0,
      },
      {
        institution: "UNIVALI · Itajaí (SC)",
        course: "Direito",
        program: "ProUni 100%",
        cutoff: 618.9,
        myScore: 732.0,
      },
      {
        institution: "PUCPR · Curitiba (PR)",
        course: "Medicina",
        program: "ProUni 100%",
        cutoff: 759.4,
        myScore: 732.0,
      },
    ],
  },
};

export function LandingPreview() {
  const [pillar, setPillar] = useState<PreviewPillar>("caderno");
  const [paperMode, setPaperMode] = useState(true);
  const [bookletPage, setBookletPage] = useState<1 | 2>(1);
  const [selectedAlt, setSelectedAlt] = useState<string>("C");
  const [crossedAlts, setCrossedAlts] = useState<string[]>(["A", "D"]);
  const [highlighted, setHighlighted] = useState(true);
  const [flaggedTri, setFlaggedTri] = useState(true);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);
  const [ingressoModality, setIngressoModality] = useState<"AC" | "L1" | "PROUNI">("AC");

  const toggleCross = (letter: string) => {
    setCrossedAlts((prev) =>
      prev.includes(letter)
        ? prev.filter((item) => item !== letter)
        : [...prev, letter],
    );
  };

  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden">
      {/* Navegação dos 5 pilares */}
      <div
        role="tablist"
        aria-label="Pilares do Fólio"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border-b border-border bg-secondary/30"
      >
        {PILLARS.map((item) => {
          const Icon = item.icon;
          const active = pillar === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPillar(item.id)}
              className={cn(
                "text-left px-4 py-3.5 transition-colors border-b-2 -mb-px flex items-start gap-3",
                active
                  ? "border-primary bg-card text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/40",
              )}
            >
              <span className="font-mono text-[11px] tabular-nums text-primary mt-0.5 shrink-0">
                {item.index}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-medium leading-snug">
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="truncate">{item.shortLabel}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* PILAR 1: Caderno Paginado com Folheamento */}
      {pillar === "caderno" && (
        <div>
          <div className="px-5 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-card">
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">Caderno Paginado com Folheamento</strong>{" "}
              (fiel à prova impressa 2026): duas colunas, Modo Papel/Blackout, marca-texto e flag TRI.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-md border border-border bg-secondary/40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setBookletPage(1)}
                  disabled={bookletPage === 1}
                  className="px-2 py-1 text-[11px] font-mono disabled:opacity-40 hover:bg-secondary transition"
                  aria-label="Folha anterior"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 py-1 text-[11px] font-mono tabular-nums border-x border-border">
                  Folha {bookletPage === 1 ? "02" : "03"} / 45
                </span>
                <button
                  type="button"
                  onClick={() => setBookletPage(2)}
                  disabled={bookletPage === 2}
                  className="px-2 py-1 text-[11px] font-mono disabled:opacity-40 hover:bg-secondary transition"
                  aria-label="Próxima folha"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setHighlighted((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono transition",
                  highlighted
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                <Highlighter className="w-3 h-3" />
                Marca-texto
              </button>
              <button
                type="button"
                onClick={() => setPaperMode((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-secondary/50 hover:bg-secondary text-[11px] font-mono text-foreground transition"
              >
                {paperMode ? (
                  <>
                    <Moon className="w-3 h-3 text-primary" />
                    Ver em Blackout
                  </>
                ) : (
                  <>
                    <Sun className="w-3 h-3 text-primary" />
                    Ver em Papel Oficial
                  </>
                )}
              </button>
            </div>
          </div>

          <div
            className={cn(
              "p-5 sm:p-7 transition-colors",
              paperMode
                ? "bg-[#FBFBF9] text-[#141413]"
                : "bg-[#0A0A0B] text-[#F4F4F5]",
            )}
          >
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 border-b pb-3 mb-5",
                paperMode ? "border-[#DFDDD5]" : "border-[#222226]",
              )}
            >
              <span
                className={cn(
                  "font-mono text-[11px] uppercase tracking-widest",
                  paperMode ? "text-[#5C5B57]" : "text-[#A1A1AA]",
                )}
              >
                {bookletPage === 1
                  ? "ENEM 2026 · 2º Dia · Caderno Azul · Folha 02"
                  : "ENEM 2026 · 2º Dia · Caderno Azul · Folha 03"}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setFlaggedTri((v) => !v)}
                  className={cn(
                    "font-mono text-[11px] px-2 py-0.5 rounded border transition",
                    flaggedTri
                      ? paperMode
                        ? "border-[#8C5E1A] bg-[#8C5E1A]/12 text-[#8C5E1A]"
                        : "border-[#D4A359] bg-[#D4A359]/15 text-[#D4A359]"
                      : paperMode
                        ? "border-[#DFDDD5] text-[#5C5B57]"
                        : "border-[#222226] text-[#A1A1AA]",
                  )}
                >
                  {flaggedTri ? "⚑ Revisão TRI ativa" : "Marcar revisão TRI"}
                </button>
                <span className="font-mono text-xs tabular-nums font-medium">
                  04:42:18
                </span>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6 font-serif text-[15px] leading-relaxed">
              <div
                className={cn(
                  "space-y-3 md:border-r md:pr-6",
                  paperMode ? "md:border-[#DFDDD5]" : "md:border-[#222226]",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "font-mono text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-sm",
                      paperMode
                        ? "bg-[#141413] text-[#FBFBF9]"
                        : "bg-[#F4F4F5] text-[#0A0A0B]",
                    )}
                  >
                    Questão 136
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[11px]",
                      paperMode ? "text-[#5C5B57]" : "text-[#A1A1AA]",
                    )}
                  >
                    Porcentagem · Regra de três
                  </span>
                </div>
                <p>
                  Um reservatório hídrico operava com{" "}
                  <mark
                    className={cn(
                      "rounded-xs px-0.5 transition-colors",
                      highlighted
                        ? paperMode
                          ? "bg-[#FDE68A] text-[#141413]"
                          : "bg-[#D4A359]/30 text-[#F4F4F5]"
                        : "bg-transparent text-inherit",
                    )}
                  >
                    60% de sua capacidade total
                  </mark>{" "}
                  no início da estação seca. Após dois meses sem chuvas, o
                  volume armazenado sofreu{" "}
                  <mark
                    className={cn(
                      "rounded-xs px-0.5 transition-colors",
                      highlighted
                        ? paperMode
                          ? "bg-[#FDE68A] text-[#141413]"
                          : "bg-[#D4A359]/30 text-[#F4F4F5]"
                        : "bg-transparent text-inherit",
                    )}
                  >
                    redução de 25% em relação ao volume inicial
                  </mark>
                  .
                </p>
                <p className="font-medium">
                  Qual percentual da capacidade total do reservatório permaneceu
                  disponível?
                </p>
              </div>

              <div className="space-y-2 text-sm font-sans">
                {SAMPLE_ALTERNATIVES.map((alt) => {
                  const isSelected = selectedAlt === alt.letter;
                  const isCrossed = crossedAlts.includes(alt.letter);
                  return (
                    <div
                      key={alt.letter}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        toggleCross(alt.letter);
                      }}
                      className={cn(
                        "flex items-center justify-between gap-2 px-3 py-2 rounded-md border transition select-none",
                        isSelected
                          ? paperMode
                            ? "border-[#8C5E1A] bg-[#8C5E1A]/10"
                            : "border-[#D4A359] bg-[#D4A359]/15"
                          : paperMode
                            ? "border-[#DFDDD5] bg-white hover:border-[#8C5E1A]/40"
                            : "border-[#222226] bg-[#111113] hover:border-[#D4A359]/40",
                        isCrossed && "opacity-45",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedAlt(alt.letter)}
                        className="flex-1 flex items-center gap-3 text-left"
                      >
                        <span className="font-mono text-xs font-semibold w-5">
                          {alt.letter}
                        </span>
                        <span className={cn(isCrossed && "line-through")}>
                          {alt.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCross(alt.letter)}
                        title="Riscar alternativa"
                        className={cn(
                          "font-mono text-[10px] px-1.5 py-0.5 rounded border transition",
                          paperMode
                            ? "border-[#DFDDD5] text-[#5C5B57] hover:text-[#141413]"
                            : "border-[#222226] text-[#A1A1AA] hover:text-[#F4F4F5]",
                        )}
                      >
                        {isCrossed ? "Desfazer" : "Riscar"}
                      </button>
                    </div>
                  );
                })}
                <p
                  className={cn(
                    "text-[11px] pt-1 font-mono",
                    paperMode ? "text-[#5C5B57]" : "text-[#A1A1AA]",
                  )}
                >
                  Clique para marcar · Clique direito (ou botão Riscar) para eliminar distratores
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PILAR 2: Estudo Livre 100% Funcional Sem IA */}
      {pillar === "estudo" && (
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-secondary border border-border">
                ENEM 2023 · Q142
              </span>
              <span className="text-xs text-muted-foreground">
                Física · Eletrodinâmica · Incidência Alta
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-mono text-primary">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Gabarito: C · Active Recall
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-border text-muted-foreground">
                100% funcional sem IA
              </span>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Bloco Feynman + Fórmula */}
            <div className="lg:col-span-7 space-y-4">
              <div className="border border-border rounded-lg p-4 bg-background/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    Método Feynman · Sua Explicação Salva
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-primary">
                    <Check className="w-3 h-3" />
                    Salva na revisão
                  </span>
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed font-serif">
                  “Como a tensão da rede elétrica (U) é constante, ao cortar a
                  resistência do chuveiro pela metade, R cai por 2 e a potência
                  P = U²/R dobra. Logo, aquece mais no modo inverno.”
                </p>
              </div>

              <div className="border border-border rounded-lg p-4 bg-background/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    Fórmula Vinculada do Acervo
                  </p>
                  <p className="text-sm font-medium mt-0.5">
                    Potência Elétrica sob Tensão Constante
                  </p>
                </div>
                <div className="font-mono text-base px-3 py-1.5 rounded bg-secondary border border-border text-primary">
                  P = U² / R
                </div>
              </div>
            </div>

            {/* Flashcard Interativo + camada opcional de IA */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
              <button
                type="button"
                onClick={() => setFlashcardFlipped((v) => !v)}
                className="text-left border border-border hover:border-primary/50 rounded-lg p-4 bg-secondary/25 transition space-y-3 flex-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
                    Flashcard da Questão · {flashcardFlipped ? "Verso" : "Frente"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                    <RotateCcw className="w-3 h-3" />
                    Virar
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-foreground">
                  {flashcardFlipped
                    ? "Diminui o comprimento do resistor (R cai pela metade) e, como P = U²/R sob tensão constante, a potência dissipada dobra."
                    : "Por que a chave ‘Inverno’ de um chuveiro elétrico dissipa maior potência que a chave ‘Verão’?"}
                </p>
              </button>

              <div className="flex items-center justify-between text-xs text-muted-foreground border border-border/70 rounded-md px-3 py-2 bg-background/40">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  Professor IA (recurso extra opcional)
                </span>
                <span className="font-mono text-[11px]">Cache global</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PILAR 3: Evolução Baseada no Seu Histórico */}
      {pillar === "historico" && (
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Histórico do Participante · Colagem rápida sem IA + arquivo privado
              </p>
              <p className="text-sm font-medium mt-0.5">
                Comparativo entre edições oficiais, metas e Vista Pedagógica (C1–C5)
              </p>
            </div>
            <span className="font-mono text-xs text-primary tabular-nums">
              Meta Redação: 920 · Meta Geral: 740
            </span>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Tabela de evolução */}
            <div className="lg:col-span-7 border border-border rounded-lg overflow-hidden bg-background/60">
              <div className="px-4 py-2.5 border-b border-border flex items-center justify-between text-xs">
                <span className="font-medium">Edições registradas</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Boletim + Folha anexados
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left font-normal px-4 py-2">Ano</th>
                      <th className="text-right font-normal px-2.5 py-2">LC</th>
                      <th className="text-right font-normal px-2.5 py-2">CH</th>
                      <th className="text-right font-normal px-2.5 py-2">CN</th>
                      <th className="text-right font-normal px-2.5 py-2">MT</th>
                      <th className="text-right font-normal px-4 py-2 text-primary">
                        Redação
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {HISTORY_SERIES.map((row) => (
                      <tr
                        key={row.year}
                        className="border-b last:border-b-0 border-border/60"
                      >
                        <td className="px-4 py-2.5 font-semibold">{row.year}</td>
                        <td className="text-right px-2.5 py-2.5">{row.lc}</td>
                        <td className="text-right px-2.5 py-2.5">{row.ch}</td>
                        <td className="text-right px-2.5 py-2.5">{row.cn}</td>
                        <td className="text-right px-2.5 py-2.5">{row.mt}</td>
                        <td className="text-right px-4 py-2.5 font-semibold text-primary">
                          {row.red}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Vista Pedagógica C1-C5 */}
            <div className="lg:col-span-5 border border-border rounded-lg p-4 bg-background/60 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Vista Pedagógica · C1–C5
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums">
                  880 / 1000
                </span>
              </div>

              <div className="space-y-2">
                {COMPETENCIES.map((c) => {
                  const needsFocus = c.score < 160;
                  return (
                    <div key={c.code} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold">{c.code}</span>
                          <span className="text-muted-foreground">{c.label}</span>
                        </span>
                        <span
                          className={cn(
                            "font-mono tabular-nums font-medium",
                            needsFocus ? "text-destructive" : "text-foreground",
                          )}
                        >
                          {c.score}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            needsFocus ? "bg-destructive" : "bg-primary",
                          )}
                          style={{ width: `${(c.score / 200) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
                <AlertTriangle className="w-3.5 h-3.5 text-destructive shrink-0 mt-0.5" />
                <span>
                  <strong>C3 (120)</strong> está travando sua nota abaixo de 900.
                  Priorize autoria e projeto de texto.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PILAR 4: Redação na Folha Oficial de 30 Linhas */}
      {pillar === "redacao" && (
        <div className="p-5 sm:p-7 grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Folha Oficial de 30 Linhas · Análise Local em Tempo Real
              </span>
              <span className="font-mono text-[11px] tabular-nums text-primary">
                26 / 30 linhas · 384 palavras
              </span>
            </div>
            <div className="border border-border rounded-lg px-4 py-2 bg-background/60 essay-ruled-sheet font-serif text-sm text-foreground/90">
              <p>
                Dessa forma, cabe ao Ministério da Educação, por meio de oficinas
                curriculares nas escolas públicas, promover o letramento digital
                crítico, a fim de mitigar a vulnerabilidade informacional de jovens
                e adultos. Tal iniciativa pode incluir materiais didáticos
                gratuitos desenvolvidos em parceria com universidades federais.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mr-1">
                Conectivos detectados:
              </span>
              {["Dessa forma", "por meio de", "a fim de"].map((conn) => (
                <span
                  key={conn}
                  className="font-mono text-[11px] px-2 py-0.5 rounded bg-secondary border border-border text-foreground"
                >
                  {conn}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4 border border-border rounded-lg p-4 bg-background/60">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Autoavaliação · Cartilha INEP 2025
                </span>
                <span className="font-mono text-sm font-semibold text-primary tabular-nums">
                  920 / 1000
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-xs tabular-nums">
                {[
                  { c: "C1", s: 160 },
                  { c: "C2", s: 200 },
                  { c: "C3", s: 160 },
                  { c: "C4", s: 200 },
                  { c: "C5", s: 200 },
                ].map((item) => (
                  <div
                    key={item.c}
                    className="border border-border rounded py-1.5 bg-card"
                  >
                    <div className="text-[10px] text-muted-foreground">
                      {item.c}
                    </div>
                    <div className="font-semibold">{item.s}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 pt-1">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Checklist C5 (5 elementos obrigatórios)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {["Agente", "Ação", "Meio/Modo", "Efeito", "Detalhamento"].map(
                    (el) => (
                      <span
                        key={el}
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-primary/12 text-foreground border border-primary/30"
                      >
                        <Check className="w-3 h-3 text-primary" />
                        {el}
                      </span>
                    ),
                  )}
                </div>
              </div>
            </div>

            <p className="text-xs text-muted-foreground border-t border-border pt-2.5 flex items-center justify-between gap-2">
              <span>Funciona 100% offline na rubrica oficial</span>
              <span className="font-mono text-[11px] text-primary shrink-0">
                + Corretor IA opcional
              </span>
            </p>
          </div>
        </div>
      )}

      {/* PILAR 5: Simulador de Ingresso (SiSU, ProUni, UDESC e Cotas) */}
      {pillar === "ingresso" && (
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Simulador de Ingresso · SiSU, ProUni, UDESC e Cotas
              </p>
              <p className="text-sm font-medium mt-0.5">
                Cálculo automático com pesos por área, notas mínimas e termômetro de corte
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["AC", "L1", "PROUNI"] as const).map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setIngressoModality(mod)}
                  className={cn(
                    "font-mono text-[11px] px-2.5 py-1 rounded-md border transition",
                    ingressoModality === mod
                      ? "border-primary bg-primary/15 text-foreground font-semibold"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {mod === "AC" ? "Ampla (AC)" : mod === "L1" ? "Cota L1" : "ProUni 100%"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-3">
            {INGRESSO_COURSES_PREVIEW[ingressoModality].courses.map((item) => {
              const diff = item.myScore - item.cutoff;
              const passed = diff >= 0;
              return (
                <div
                  key={`${item.institution}-${item.course}`}
                  className="border border-border rounded-lg p-4 bg-background/60 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-secondary border border-border text-muted-foreground">
                        {item.program}
                      </span>
                      <span
                        className={cn(
                          "font-mono text-[10px] px-1.5 py-0.5 rounded border font-semibold",
                          passed
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {passed ? `+${diff.toFixed(1)} pts` : `${diff.toFixed(1)} pts`}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-foreground pt-1">
                      {item.course}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.institution}
                    </div>
                  </div>

                  <div className="border-t border-border pt-2.5 flex items-center justify-between font-mono text-xs tabular-nums">
                    <div>
                      <span className="text-muted-foreground">Sua média: </span>
                      <strong className="text-foreground">{item.myScore.toFixed(1)}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Corte: </span>
                      <strong className="text-primary">{item.cutoff.toFixed(1)}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
