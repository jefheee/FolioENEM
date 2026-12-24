"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  Flag,
  Highlighter,
  LayoutGrid,
  PenTool,
  Scissors,
  Sun,
  Moon,
} from "lucide-react";
import {
  finishSimulation,
  saveSimulationState,
  sendSimulationErrorsToReview,
} from "@/app/actions/simulation";
import { AREA_LABELS, type EnemArea } from "@/lib/pedagogy/taxonomy";
import { useFolioTheme } from "@/components/shared/ThemeProvider";
import { MarkdownMath } from "@/components/shared/MarkdownMath";
import { QuestionImage } from "@/components/shared/QuestionImage";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface BookletQuestion {
  id: string;
  number: number;
  area: EnemArea;
  discipline: string;
  topic: string;
  context_md: string;
  statement_md: string;
  alternatives_json: Array<{
    letter: string;
    text: string;
    file: string | null;
  }>;
  correct_option: string | null;
  is_annulled: boolean;
  images_json: string[];
}

export interface SimulationData {
  id: string;
  mode: string;
  status: string;
  essay_order: string;
  remaining_seconds: number;
  raw_score: number | null;
  estimated_tri_score: number | null;
  exam_title: string;
  essay_theme: string | null;
  state_json: {
    questionIds: string[];
    answers: Record<string, string>;
    crossed?: Record<string, string[]>;
    flagged?: string[];
    essayDraft?: string;
    essayFinal?: string;
    coherencePct?: number;
  };
}

function formatTimer(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ExamBooklet({
  simulation,
  questions,
}: {
  simulation: SimulationData;
  questions: BookletQuestion[];
}) {
  const { theme, toggleTheme } = useFolioTheme();
  const [status, setStatus] = useState(simulation.status);
  const [idx, setIdx] = useState(0);
  const [twoColumns, setTwoColumns] = useState(true);
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [hideTimer, setHideTimer] = useState(false);
  const [highlighterOn, setHighlighterOn] = useState(false);
  const [viewMode, setViewMode] = useState<"prova" | "redacao">(
    simulation.mode === "oficial_dia1" && simulation.essay_order === "inicio"
      ? "redacao"
      : "prova",
  );

  const [remaining, setRemaining] = useState(simulation.remaining_seconds);
  const [answers, setAnswers] = useState<Record<string, string>>(
    simulation.state_json.answers ?? {},
  );
  const [crossed, setCrossed] = useState<Record<string, string[]>>(
    simulation.state_json.crossed ?? {},
  );
  const [flagged, setFlagged] = useState<string[]>(
    simulation.state_json.flagged ?? [],
  );
  const [essayDraft, setEssayDraft] = useState(simulation.state_json.essayDraft ?? "");
  const [essayFinal, setEssayFinal] = useState(simulation.state_json.essayFinal ?? "");

  const [finishing, setFinishing] = useState(false);
  const [results, setResults] = useState<{
    rawScore: number;
    triScore: number | null;
    coherencePct: number;
  } | null>(
    simulation.status === "completed"
      ? {
          rawScore: simulation.raw_score ?? 0,
          triScore: simulation.estimated_tri_score,
          coherencePct: simulation.state_json.coherencePct ?? 100,
        }
      : null,
  );
  const [sentErrorsCount, setSentErrorsCount] = useState<number | null>(null);

  const current = questions[idx] ?? null;

  // Countdown timer when in_progress
  useEffect(() => {
    if (status !== "in_progress") return;
    const t = window.setInterval(() => {
      setRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Debounced auto-save every 8s on state changes
  useEffect(() => {
    if (status !== "in_progress") return;
    const handle = window.setTimeout(() => {
      saveSimulationState(simulation.id, remaining, {
        questionIds: simulation.state_json.questionIds,
        answers,
        crossed,
        flagged,
        essayDraft,
        essayFinal,
      }).catch(() => {});
    }, 3000);
    return () => window.clearTimeout(handle);
  }, [answers, crossed, flagged, essayDraft, essayFinal, status]);

  const timeAlert =
    remaining === 3600
      ? "Falta 1 hora para o encerramento."
      : remaining === 1800
        ? "Faltam 30 minutos."
        : remaining === 900
          ? "Faltam 15 minutos."
          : null;

  const toggleCross = (qId: string, letter: string) => {
    setCrossed((prev) => {
      const list = prev[qId] ?? [];
      const next = list.includes(letter)
        ? list.filter((l) => l !== letter)
        : [...list, letter];
      return { ...prev, [qId]: next };
    });
  };

  const toggleFlag = (qId: string) => {
    setFlagged((prev) =>
      prev.includes(qId) ? prev.filter((x) => x !== qId) : [...prev, qId],
    );
  };

  const handleFinish = async () => {
    setFinishing(true);
    try {
      const res = await finishSimulation(simulation.id, remaining, {
        questionIds: simulation.state_json.questionIds,
        answers,
        crossed,
        flagged,
        essayDraft,
        essayFinal,
      });
      setResults(res);
      setStatus("completed");
    } finally {
      setFinishing(false);
    }
  };

  const wrongQuestions = useMemo(() => {
    if (status !== "completed") return [];
    return questions.filter((q) => {
      if (q.is_annulled) return false;
      const sel = answers[q.id];
      return !sel || sel !== q.correct_option;
    });
  }, [status, questions, answers]);

  if (status === "completed" && results) {
    const areaBreakdown = (["LC", "CH", "CN", "MT"] as EnemArea[])
      .map((area) => {
        const qs = questions.filter((q) => q.area === area);
        const hits = qs.filter(
          (q) => q.is_annulled || answers[q.id] === q.correct_option,
        ).length;
        return { area, total: qs.length, hits };
      })
      .filter((b) => b.total > 0);

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="border border-border rounded-lg p-6 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Resultado do Simulado
            </p>
            <h1 className="font-serif text-3xl font-medium">{simulation.exam_title}</h1>
          </div>
          <div className="flex items-center gap-6 font-mono">
            <div>
              <div className="text-xs text-muted-foreground">Acertos</div>
              <div className="text-2xl font-semibold">
                {results.rawScore} / {questions.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Nota TRI Estimada</div>
              <div className="text-2xl font-semibold text-primary">
                {results.triScore ?? "-"}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Coerência TRI</div>
              <div className="text-2xl font-semibold">{results.coherencePct}%</div>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {areaBreakdown.map((b) => (
            <div key={b.area} className="border border-border rounded-lg p-4 bg-card space-y-1">
              <div className="font-mono text-xs text-muted-foreground">
                {AREA_LABELS[b.area].name}
              </div>
              <div className="font-mono text-xl font-semibold">
                {b.hits} / {b.total}
              </div>
              <div className="text-xs text-muted-foreground">
                {Math.round((b.hits / b.total) * 100)}% de acerto
              </div>
            </div>
          ))}
        </div>

        <div className="border border-border rounded-lg p-5 bg-card flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-lg font-medium">
              Caderno de Erros & Revisão Espaçada
            </h2>
            <p className="text-xs text-muted-foreground">
              {wrongQuestions.length} questões erradas ou em branco podem ir direto para sua fila SM-2.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sentErrorsCount !== null ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-primary font-mono">
                <CheckCircle2 className="w-4 h-4" />
                {sentErrorsCount} questões enviadas para Revisão
              </span>
            ) : (
              <Button
                type="button"
                disabled={wrongQuestions.length === 0}
                onClick={async () => {
                  const res = await sendSimulationErrorsToReview(
                    wrongQuestions.map((q) => q.id),
                  );
                  setSentErrorsCount(res.count);
                }}
              >
                Enviar erros para Revisão Espaçada
              </Button>
            )}
            <Link href="/simulados" className={buttonVariants({ variant: "outline" })}>
              Voltar aos Simulados
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Top Simulation Toolbar */}
      <div className="border-b border-border bg-card/90 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-serif font-medium text-sm truncate max-w-[220px]">
            {simulation.exam_title}
          </span>
          {simulation.mode === "oficial_dia1" && (
            <div className="flex items-center gap-1 rounded border border-border p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("prova")}
                className={cn(
                  "px-2.5 py-1 rounded text-xs",
                  viewMode === "prova" ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                )}
              >
                Caderno ({Object.keys(answers).length}/{questions.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("redacao")}
                className={cn(
                  "px-2.5 py-1 rounded text-xs inline-flex items-center gap-1",
                  viewMode === "redacao" ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                )}
              >
                <PenTool className="w-3 h-3" />
                Redação
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Timer */}
          <div className="flex items-center gap-1.5 font-mono text-xs border border-border rounded px-2.5 py-1 bg-background/60">
            {!hideTimer && <span className="tabular-nums">{formatTimer(remaining)}</span>}
            <button
              type="button"
              onClick={() => setHideTimer((h) => !h)}
              title={hideTimer ? "Exibir cronômetro" : "Ocultar cronômetro"}
              className="text-muted-foreground hover:text-foreground"
            >
              {hideTimer ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          </div>

          <Button
            type="button"
            variant={twoColumns ? "secondary" : "outline"}
            size="sm"
            className="h-8 text-xs hidden md:inline-flex"
            onClick={() => setTwoColumns((c) => !c)}
          >
            <Columns2 className="w-3.5 h-3.5 mr-1" />
            {twoColumns ? "2 Colunas" : "1 Coluna"}
          </Button>

          <Button
            type="button"
            variant={highlighterOn ? "secondary" : "outline"}
            size="sm"
            className="h-8 text-xs"
            onClick={() => setHighlighterOn((h) => !h)}
            title="Modo marca-texto visual"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </Button>

          <div className="hidden sm:flex items-center border border-border rounded">
            {(["sm", "md", "lg"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                className={cn(
                  "px-2 py-1 text-[11px] font-mono uppercase",
                  fontSize === sz ? "bg-secondary text-foreground" : "text-muted-foreground",
                )}
              >
                {sz === "sm" ? "P" : sz === "md" ? "M" : "G"}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </Button>

          {/* Cartão-Resposta Drawer */}
          <Sheet>
            <SheetTrigger
              render={
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs" />
              }
            >
              <LayoutGrid className="w-3.5 h-3.5 mr-1.5" />
              Cartão ({Object.keys(answers).length}/{questions.length})
            </SheetTrigger>
            <SheetContent className="bg-card border-border w-80 sm:w-96 overflow-y-auto">
              <SheetHeader>
                <SheetTitle className="font-serif">Cartão-Resposta</SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-5 gap-2 pt-4">
                {questions.map((q, i) => {
                  const ans = answers[q.id];
                  const isFlag = flagged.includes(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setViewMode("prova");
                        setIdx(i);
                      }}
                      className={cn(
                        "h-10 rounded border font-mono text-xs flex flex-col items-center justify-center relative",
                        i === idx && "ring-2 ring-primary",
                        ans
                          ? "bg-primary/20 border-primary text-foreground"
                          : "border-border bg-background/40 text-muted-foreground",
                      )}
                    >
                      <span>{q.number}</span>
                      <span className="text-[10px] font-semibold">{ans ?? "·"}</span>
                      {isFlag && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 absolute top-1 right-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </SheetContent>
          </Sheet>

          <Button
            type="button"
            size="sm"
            className="h-8 text-xs"
            disabled={finishing}
            onClick={handleFinish}
          >
            {finishing ? "Entregando..." : "Entregar Prova"}
          </Button>
        </div>
      </div>

      {timeAlert && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-1.5 text-xs text-center font-mono flex items-center justify-center gap-2">
          <AlertCircle className="w-3.5 h-3.5" />
          {timeAlert}
        </div>
      )}

      {/* Main Content */}
      {viewMode === "redacao" ? (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 border border-border rounded-lg p-5 bg-card space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-primary">
              Proposta de Redação — 1º Dia
            </p>
            <h2 className="font-serif text-xl font-medium">
              {simulation.essay_theme ?? "Tema oficial do caderno"}
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Seu texto é salvo automaticamente junto com o simulado. Ao finalizar,
              você pode submetê-lo no Laboratório de Redação para avaliação C1–C5.
            </p>
          </div>
          <div className="lg:col-span-8 border border-border rounded-lg p-5 bg-card space-y-3">
            <div className="text-xs font-mono text-muted-foreground">
              Folha Pautada (30 linhas) — Rascunho e Definitiva
            </div>
            <Textarea
              rows={18}
              value={essayFinal}
              onChange={(e) => setEssayFinal(e.target.value)}
              placeholder="Escreva sua redação oficial aqui..."
              className="essay-ruled-sheet font-serif text-[15px] min-h-[480px] bg-background/50 p-4"
            />
          </div>
        </div>
      ) : current ? (
        <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* Booklet Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                {AREA_LABELS[current.area].fullName}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={flagged.includes(current.id) ? "secondary" : "outline"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => toggleFlag(current.id)}
              >
                <Flag
                  className={cn(
                    "w-3 h-3 mr-1",
                    flagged.includes(current.id) && "fill-amber-400 text-amber-400",
                  )}
                />
                {flagged.includes(current.id) ? "Marcada p/ revisão" : "Pular / Revisar"}
              </Button>
            </div>
          </div>

          {/* 2-Column or 1-Column Booklet */}
          <div
            className={cn(
              "border border-border rounded-lg p-6 bg-card",
              twoColumns ? "grid md:grid-cols-2 gap-8" : "max-w-3xl mx-auto space-y-6",
              fontSize === "sm" && "text-sm",
              fontSize === "md" && "text-[15px]",
              fontSize === "lg" && "text-base",
            )}
          >
            <div
              className={cn(
                "exam-reading-prose space-y-4",
                twoColumns && "md:border-r md:border-border md:pr-8",
                highlighterOn && "selection:bg-yellow-300 selection:text-black cursor-text",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded bg-primary text-primary-foreground">
                  Questão {current.number}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {idx + 1} de {questions.length}
                </span>
              </div>

              {current.context_md && <MarkdownMath content={current.context_md} />}
              {current.images_json?.map((src, i) => (
                <QuestionImage key={i} src={src} alt={`Imagem Q${current.number}`} />
              ))}
              {current.statement_md && (
                <div className="font-medium pt-1">
                  <MarkdownMath content={current.statement_md} />
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {current.alternatives_json?.map((alt) => {
                const isSelected = answers[current.id] === alt.letter;
                const isCrossed = (crossed[current.id] ?? []).includes(alt.letter);

                return (
                  <div
                    key={alt.letter}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      toggleCross(current.id, alt.letter);
                    }}
                    className={cn(
                      "flex items-start gap-3 p-3 rounded-md border transition",
                      isSelected
                        ? "border-primary bg-primary/15"
                        : "border-border bg-background/40 hover:border-muted-foreground/50",
                      isCrossed && "opacity-45",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [current.id]: alt.letter }))
                      }
                      className="flex-1 flex items-start gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "font-mono text-xs font-semibold w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border",
                        )}
                      >
                        {alt.letter}
                      </span>
                      <div className={cn("text-sm flex-1", isCrossed && "line-through")}>
                        {alt.text && <MarkdownMath content={alt.text} />}
                        {alt.file && <QuestionImage src={alt.file} alt={`Alt ${alt.letter}`} />}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleCross(current.id, alt.letter)}
                      title="Riscar alternativa"
                      className="p-1 text-muted-foreground hover:text-foreground"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              <div className="pt-4 flex items-center justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={idx === 0}
                  onClick={() => setIdx((i) => Math.max(0, i - 1))}
                >
                  ← Anterior
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={idx >= questions.length - 1}
                  onClick={() => setIdx((i) => Math.min(questions.length - 1, i + 1))}
                >
                  Próxima →
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
