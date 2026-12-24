"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CloudOff,
  Columns2,
  Eraser,
  Eye,
  EyeOff,
  Flag,
  Highlighter,
  LayoutGrid,
  Moon,
  PenTool,
  Scissors,
  Sun,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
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
    highlights?: Record<string, string[]>;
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

function estimateLines(text: string): number {
  if (!text.trim()) return 0;
  return text.split("\n").reduce((sum, line) => {
    const wrapped = Math.max(1, Math.ceil(line.length / 72));
    return sum + wrapped;
  }, 0);
}

/**
 * Aplica marcações <mark> de forma segura apenas em TextNodes dentro do container.
 */
function applyTextHighlights(container: HTMLElement, phrases: string[]) {
  if (phrases.length === 0) return;

  for (const phrase of phrases) {
    const clean = phrase.trim();
    if (clean.length < 3) continue;

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let node = walker.nextNode();
    while (node) {
      const parent = node.parentElement;
      if (
        parent &&
        parent.tagName !== "MARK" &&
        !parent.closest(".katex") &&
        node.nodeValue &&
        node.nodeValue.includes(clean)
      ) {
        textNodes.push(node as Text);
      }
      node = walker.nextNode();
    }

    for (const textNode of textNodes) {
      const text = textNode.nodeValue ?? "";
      const pos = text.indexOf(clean);
      if (pos === -1) continue;

      const before = document.createTextNode(text.slice(0, pos));
      const mark = document.createElement("mark");
      mark.className =
        "bg-amber-300/75 dark:bg-amber-400/35 text-foreground rounded-xs px-0.5";
      mark.textContent = clean;
      const after = document.createTextNode(text.slice(pos + clean.length));

      const frag = document.createDocumentFragment();
      if (before.nodeValue) frag.appendChild(before);
      frag.appendChild(mark);
      if (after.nodeValue) frag.appendChild(after);
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }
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
  const [essayTab, setEssayTab] = useState<"definitiva" | "rascunho">("definitiva");
  const [confirmOpen, setConfirmOpen] = useState(false);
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
  const [highlights, setHighlights] = useState<Record<string, string[]>>(
    simulation.state_json.highlights ?? {},
  );
  const [essayDraft, setEssayDraft] = useState(simulation.state_json.essayDraft ?? "");
  const [essayFinal, setEssayFinal] = useState(simulation.state_json.essayFinal ?? "");

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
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

  const proseRef = useRef<HTMLDivElement | null>(null);
  const remainingRef = useRef(remaining);

  useEffect(() => {
    remainingRef.current = remaining;
  }, [remaining]);

  const current = questions[idx] ?? null;
  const currentHighlights = useMemo(
    () => (current ? highlights[current.id] ?? [] : []),
    [current, highlights],
  );
  const highlightKey = currentHighlights.join("||");

  const persistState = useCallback(async () => {
    if (status !== "in_progress") return;
    setSaveStatus("saving");
    const payload = {
      questionIds: simulation.state_json.questionIds,
      answers,
      crossed,
      flagged,
      highlights,
      essayDraft,
      essayFinal,
    };
    try {
      window.localStorage.setItem(
        `folio-sim-${simulation.id}`,
        JSON.stringify({ remaining: remainingRef.current, state: payload }),
      );
    } catch {
      // ignore storage quota errors
    }
    try {
      await saveSimulationState(simulation.id, remainingRef.current, payload);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  }, [
    status,
    simulation.id,
    simulation.state_json.questionIds,
    answers,
    crossed,
    flagged,
    highlights,
    essayDraft,
    essayFinal,
  ]);

  // Countdown timer when in_progress
  useEffect(() => {
    if (status !== "in_progress") return;
    const t = window.setInterval(() => {
      setRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Debounced auto-save on any state change
  useEffect(() => {
    if (status !== "in_progress") return;
    const handle = window.setTimeout(() => {
      void persistState();
    }, 2500);
    return () => window.clearTimeout(handle);
  }, [persistState, status]);

  // Periodic timer checkpoint every 30s so remaining time stays accurate
  useEffect(() => {
    if (status !== "in_progress") return;
    const handle = window.setInterval(() => {
      void persistState();
    }, 30000);
    return () => window.clearInterval(handle);
  }, [persistState, status]);

  // Apply text highlights to the current question prose safely after render
  useEffect(() => {
    if (!proseRef.current || currentHighlights.length === 0) return;
    applyTextHighlights(proseRef.current, currentHighlights);
  }, [current?.id, highlightKey, currentHighlights, viewMode]);

  const handleProseSelection = () => {
    if (!highlighterOn || !current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (text.length < 3 || text.length > 260) return;
    if (proseRef.current && !proseRef.current.contains(sel.anchorNode)) return;

    setHighlights((prev) => {
      const existing = prev[current.id] ?? [];
      if (existing.includes(text)) return prev;
      return { ...prev, [current.id]: [...existing, text] };
    });
    sel.removeAllRanges();
  };

  const clearCurrentHighlights = () => {
    if (!current) return;
    setHighlights((prev) => {
      const next = { ...prev };
      delete next[current.id];
      return next;
    });
  };

  const timeAlert =
    remaining <= 900 && remaining > 0
      ? "Faltam menos de 15 minutos para o encerramento."
      : remaining <= 1800 && remaining > 1740
        ? "Faltam 30 minutos."
        : remaining <= 3600 && remaining > 3540
          ? "Falta 1 hora para o encerramento."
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
      try {
        window.localStorage.removeItem(`folio-sim-${simulation.id}`);
      } catch {
        // ignore
      }
      setResults(res);
      setStatus("completed");
      setConfirmOpen(false);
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

  const essayLines = estimateLines(essayFinal);
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);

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
            <h1 className="font-serif text-3xl font-medium text-foreground">
              {simulation.exam_title}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-6 font-mono">
            <div>
              <div className="text-xs text-muted-foreground">Acertos</div>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {results.rawScore} / {questions.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Nota TRI Estimada</div>
              <div className="text-2xl font-semibold tabular-nums text-primary">
                {results.triScore ?? "-"}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Coerência TRI</div>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {results.coherencePct}%
              </div>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {areaBreakdown.map((b) => (
            <div key={b.area} className="border border-border rounded-lg p-4 bg-card space-y-1">
              <div className="font-mono text-xs text-muted-foreground">
                {AREA_LABELS[b.area].name}
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums text-foreground">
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
            <h2 className="font-serif text-lg font-medium text-foreground">
              Caderno de Erros &amp; Revisão Espaçada
            </h2>
            <p className="text-xs text-muted-foreground">
              {wrongQuestions.length} questões erradas ou em branco podem ir direto para sua fila SM-2.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
              Ver no Painel
            </Link>
            <Link href="/simulados" className={buttonVariants({ variant: "outline" })}>
              Voltar aos Simulados
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col bg-background text-foreground">
      {/* Top Simulation Toolbar */}
      <div className="border-b border-border bg-card px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span className="font-serif font-medium text-sm text-foreground truncate max-w-[220px]">
            {simulation.exam_title}
          </span>
          {simulation.mode === "oficial_dia1" && (
            <div className="flex items-center gap-1 rounded border border-border p-0.5 bg-background">
              <button
                type="button"
                onClick={() => setViewMode("prova")}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                  viewMode === "prova"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Caderno ({answeredCount}/{questions.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("redacao")}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1 transition-colors",
                  viewMode === "redacao"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <PenTool className="w-3 h-3" />
                Redação ({essayLines}L)
              </button>
            </div>
          )}

          {/* Auto-save status indicator */}
          <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
            {saveStatus === "saving" && "Salvando..."}
            {saveStatus === "saved" && (
              <>
                <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                Salvo
              </>
            )}
            {saveStatus === "error" && (
              <button
                type="button"
                onClick={() => void persistState()}
                className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 underline"
              >
                <CloudOff className="w-3 h-3" />
                Tentar salvar
              </button>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Timer */}
          <div className="flex items-center gap-1.5 font-mono text-xs border border-border rounded px-2.5 py-1 bg-background text-foreground">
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
            variant={highlighterOn ? "default" : "outline"}
            size="sm"
            className="h-8 text-xs"
            onClick={() => setHighlighterOn((h) => !h)}
            title={
              highlighterOn
                ? "Marca-texto ativo: selecione trechos do enunciado para grifar"
                : "Ativar marca-texto"
            }
          >
            <Highlighter className="w-3.5 h-3.5 mr-1" />
            <span className="hidden sm:inline">Grifar</span>
          </Button>

          <div className="hidden sm:flex items-center border border-border rounded bg-background">
            {(["sm", "md", "lg"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                className={cn(
                  "px-2 py-1 text-[11px] font-mono uppercase transition-colors",
                  fontSize === sz
                    ? "bg-secondary text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground",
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
            title="Alternar Modo Papel / Blackout"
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
              Cartão ({answeredCount}/{questions.length})
            </SheetTrigger>
            <SheetContent className="bg-card border-border w-80 sm:w-96 overflow-y-auto">
              <SheetHeader>
                <SheetTitle className="font-serif">Cartão-Resposta</SheetTitle>
              </SheetHeader>
              <div className="px-4 pb-2 flex items-center justify-between text-xs font-mono text-muted-foreground">
                <span>Respondidas: {answeredCount}/{questions.length}</span>
                <span>Marcadas TRI: {flagged.length}</span>
              </div>
              <div className="grid grid-cols-5 gap-2 p-4 pt-2">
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
                        "h-10 rounded border font-mono text-xs flex flex-col items-center justify-center relative transition-colors",
                        i === idx && viewMode === "prova" && "ring-2 ring-primary",
                        ans
                          ? "bg-primary/20 border-primary text-foreground font-semibold"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span>{q.number}</span>
                      <span className="text-[10px] font-semibold">{ans ?? "·"}</span>
                      {isFlag && (
                        <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400 absolute top-1 right-1" />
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
            onClick={() => setConfirmOpen(true)}
          >
            Entregar Prova
          </Button>
        </div>
      </div>

      {timeAlert && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-1.5 text-xs text-center font-mono text-amber-900 dark:text-amber-300 flex items-center justify-center gap-2">
          <AlertCircle className="w-3.5 h-3.5" />
          {timeAlert}
        </div>
      )}

      {/* Main Content */}
      {viewMode === "redacao" ? (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 border border-border rounded-lg p-5 bg-card space-y-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-primary">
              Proposta de Redação — 1º Dia ({simulation.essay_order})
            </p>
            <h2 className="font-serif text-xl font-medium text-foreground">
              {simulation.essay_theme ?? "Tema oficial do caderno"}
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Seu texto é salvo automaticamente junto com o simulado. Use a aba Rascunho
              para o projeto de texto e transcreva na Versão Definitiva (8 a 30 linhas).
            </p>

            <div className="border-t border-border pt-3 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Linhas (definitiva):</span>
                <span
                  className={cn(
                    "font-semibold",
                    essayLines > 30
                      ? "text-destructive"
                      : essayLines < 8
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-400",
                  )}
                >
                  {essayLines} / 30
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => setViewMode("prova")}
            >
              Ir para o Caderno de Questões →
            </Button>
          </div>

          <div className="lg:col-span-8 border border-border rounded-lg p-5 bg-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEssayTab("definitiva")}
                  className={cn(
                    "px-3 py-1 rounded text-xs font-medium border transition-colors",
                    essayTab === "definitiva"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Versão Definitiva (30 linhas)
                </button>
                <button
                  type="button"
                  onClick={() => setEssayTab("rascunho")}
                  className={cn(
                    "px-3 py-1 rounded text-xs font-medium border transition-colors",
                    essayTab === "rascunho"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Rascunho
                </button>
              </div>
              <span className="text-xs font-mono text-muted-foreground">
                Auto-save ativo
              </span>
            </div>

            <Textarea
              rows={18}
              value={essayTab === "definitiva" ? essayFinal : essayDraft}
              onChange={(e) =>
                essayTab === "definitiva"
                  ? setEssayFinal(e.target.value)
                  : setEssayDraft(e.target.value)
              }
              placeholder={
                essayTab === "definitiva"
                  ? "Escreva sua redação oficial aqui (entre 8 e 30 linhas)..."
                  : "Rascunho livre e projeto de texto..."
              }
              className="essay-ruled-sheet font-serif text-[15px] min-h-[480px] bg-background p-4 text-foreground"
            />
          </div>
        </div>
      ) : current ? (
        <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* Booklet Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                {AREA_LABELS[current.area].fullName}
              </span>
              {highlighterOn && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-300/40 dark:bg-amber-400/20 text-amber-900 dark:text-amber-300 border border-amber-500/40">
                  Marca-texto ativo — selecione trechos do texto
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {currentHighlights.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground"
                  onClick={clearCurrentHighlights}
                >
                  <Eraser className="w-3 h-3 mr-1" />
                  Limpar grifos ({currentHighlights.length})
                </Button>
              )}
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
                    flagged.includes(current.id) &&
                      "fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400",
                  )}
                />
                {flagged.includes(current.id) ? "Marcada (TRI)" : "Pular / Revisar (TRI)"}
              </Button>
            </div>
          </div>

          {/* 2-Column or 1-Column Booklet */}
          <div
            className={cn(
              "border border-border rounded-lg p-5 sm:p-6 bg-card",
              twoColumns ? "grid md:grid-cols-2 gap-8" : "max-w-3xl mx-auto space-y-6",
              fontSize === "sm" && "text-sm",
              fontSize === "md" && "text-[15px]",
              fontSize === "lg" && "text-base",
            )}
          >
            <div
              ref={proseRef}
              key={`${current.id}-${highlightKey}`}
              onMouseUp={handleProseSelection}
              onTouchEnd={handleProseSelection}
              className={cn(
                "exam-reading-prose space-y-4 min-w-0",
                twoColumns && "md:border-r md:border-border md:pr-8",
                highlighterOn && "selection:bg-amber-300 selection:text-black cursor-text",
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
                <div className="font-medium pt-1 text-foreground">
                  <MarkdownMath content={current.statement_md} />
                </div>
              )}
            </div>

            <div className="space-y-2.5 min-w-0">
              <p className="text-[11px] font-mono text-muted-foreground pb-0.5">
                Clique direito (ou toque na tesoura) para riscar distratores
              </p>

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
                      "flex items-start gap-2.5 p-3 rounded-md border transition",
                      isSelected
                        ? "border-primary bg-primary/15"
                        : "border-border bg-background/60 hover:border-muted-foreground/60",
                      isCrossed && "opacity-45",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [current.id]: alt.letter }))
                      }
                      className="flex-1 flex items-start gap-3 text-left min-w-0"
                    >
                      <span
                        className={cn(
                          "font-mono text-xs font-semibold w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-foreground",
                        )}
                      >
                        {alt.letter}
                      </span>
                      <div
                        className={cn(
                          "text-sm flex-1 min-w-0 text-foreground",
                          isCrossed && "line-through",
                        )}
                      >
                        {alt.text && <MarkdownMath content={alt.text} />}
                        {alt.file && <QuestionImage src={alt.file} alt={`Alt ${alt.letter}`} />}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleCross(current.id, alt.letter)}
                      title={isCrossed ? "Desfazer risco" : "Riscar alternativa"}
                      aria-label={
                        isCrossed
                          ? `Desfazer risco da alternativa ${alt.letter}`
                          : `Riscar alternativa ${alt.letter}`
                      }
                      className={cn(
                        "shrink-0 inline-flex items-center justify-center rounded border px-1.5 py-1.5 text-xs transition-colors",
                        isCrossed
                          ? "border-primary/50 bg-primary/10 text-primary"
                          : "border-transparent text-muted-foreground hover:text-foreground hover:border-border",
                      )}
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              <div className="pt-4 flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={idx === 0}
                  onClick={() => setIdx((i) => Math.max(0, i - 1))}
                >
                  ← Anterior
                </Button>

                {idx >= questions.length - 1 ? (
                  simulation.mode === "oficial_dia1" && essayLines === 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setViewMode("redacao")}
                    >
                      <PenTool className="w-3.5 h-3.5 mr-1.5" />
                      Ir para a Redação →
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setConfirmOpen(true)}
                    >
                      Revisar e Entregar Prova
                    </Button>
                  )
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIdx((i) => Math.min(questions.length - 1, i + 1))}
                  >
                    Próxima →
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Confirm Submit Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="bg-card border-border max-w-md space-y-4">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">
              Entregar {simulation.exam_title}?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <div className="flex justify-between font-mono text-xs border-b border-border pb-2">
              <span>Questões respondidas</span>
              <span className="text-foreground font-semibold">
                {answeredCount} / {questions.length}
              </span>
            </div>
            {unansweredCount > 0 && (
              <div className="flex justify-between font-mono text-xs border-b border-border pb-2">
                <span>Em branco</span>
                <span className="text-amber-800 dark:text-amber-300 font-semibold">
                  {unansweredCount}
                </span>
              </div>
            )}
            {flagged.length > 0 && (
              <div className="flex justify-between font-mono text-xs border-b border-border pb-2">
                <span>Marcadas para revisão (TRI)</span>
                <span className="text-foreground font-semibold">{flagged.length}</span>
              </div>
            )}
            {simulation.mode === "oficial_dia1" && (
              <div className="flex justify-between font-mono text-xs border-b border-border pb-2">
                <span>Redação (definitiva)</span>
                <span className="text-foreground font-semibold">{essayLines} linhas</span>
              </div>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmOpen(false)}
            >
              Continuar prova
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={finishing}
              onClick={handleFinish}
            >
              {finishing ? "Calculando TRI..." : "Confirmar entrega"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
