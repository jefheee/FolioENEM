"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Columns2,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Highlighter,
  LayoutGrid,
  Moon,
  Palette,
  PenTool,
  Sun,
} from "lucide-react";
import {
  finishSimulation,
  saveSimulationState,
  sendSimulationErrorsToReview,
} from "@/app/actions/simulation";
import { AREA_LABELS, type EnemArea } from "@/lib/pedagogy/taxonomy";
import {
  paginateBooklet,
  type BookletPage,
  type BookletQuestion,
  type EssaySupportingText,
} from "@/lib/booklet/paginator";
import {
  BOOKLET_COLORS_BY_DAY,
  getBookletTheme,
  normalizeBookletThemeKey,
  type BookletThemeKey,
} from "@/lib/booklet/themes";
import { useFolioTheme } from "@/components/shared/ThemeProvider";
import { BookletCoverPage } from "@/components/simulation/BookletCoverPage";
import { BookletPageView } from "@/components/simulation/BookletPageView";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import "./booklet-flip.css";

export type { BookletQuestion };

export interface SimulationData {
  id: string;
  mode: string;
  status: string;
  essay_order: string;
  remaining_seconds: number;
  raw_score: number | null;
  estimated_tri_score: number | null;
  exam_title: string;
  year?: number | null;
  day?: number | null;
  booklet_theme?: string | null;
  cover_phrase?: string | null;
  essay_theme: string | null;
  essay_supporting_texts_json?: EssaySupportingText[] | null;
  state_json: {
    questionIds: string[];
    answers: Record<string, string>;
    crossed?: Record<string, string[]>;
    flagged?: string[];
    highlights?: Record<string, string[]>;
    essayDraft?: string;
    essayFinal?: string;
    coherencePct?: number;
    bookletTheme?: BookletThemeKey;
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

export function ExamBooklet({
  simulation,
  questions,
  initialThemeOverride,
}: {
  simulation: SimulationData;
  questions: BookletQuestion[];
  initialThemeOverride?: string | null;
}) {
  const { theme: folioTheme, toggleTheme } = useFolioTheme();
  const isPaper = folioTheme === "paper";

  const examDay: 1 | 2 =
    simulation.day === 2 || simulation.mode === "oficial_dia2" ? 2 : 1;
  const examYear = simulation.year ?? 2026;
  const hasEssay =
    simulation.mode === "oficial_dia1" || Boolean(simulation.essay_theme);

  const [status, setStatus] = useState(simulation.status);
  const [bookletColor, setBookletColor] = useState<BookletThemeKey>(() =>
    normalizeBookletThemeKey(
      initialThemeOverride ??
        simulation.state_json.bookletTheme ??
        simulation.booklet_theme,
      examDay,
    ),
  );
  const activeBookletTheme = useMemo(
    () => getBookletTheme(bookletColor, examDay),
    [bookletColor, examDay],
  );

  const paginated = useMemo(
    () =>
      paginateBooklet(questions, {
        hasEssay,
        essayTheme: simulation.essay_theme,
        essaySupportingTexts: simulation.essay_supporting_texts_json,
        day: examDay,
      }),
    [
      questions,
      hasEssay,
      simulation.essay_theme,
      simulation.essay_supporting_texts_json,
      examDay,
    ],
  );

  const [pageIndex, setPageIndex] = useState<number>(() => {
    if (
      simulation.mode === "oficial_dia1" &&
      simulation.essay_order === "inicio" &&
      paginated.essayProposalPageIndex !== null
    ) {
      return paginated.essayProposalPageIndex;
    }
    return 0;
  });
  const [flipDirection, setFlipDirection] = useState<"next" | "prev" | null>(null);
  const [flipTick, setFlipTick] = useState(0);

  const [spreadMode, setSpreadMode] = useState(false);
  const [twoColumns, setTwoColumns] = useState(true);
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [hideTimer, setHideTimer] = useState(false);
  const [highlighterOn, setHighlighterOn] = useState(false);
  const [essayTab, setEssayTab] = useState<"definitiva" | "rascunho">("definitiva");
  const [confirmOpen, setConfirmOpen] = useState(false);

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
  const [essayDraft, setEssayDraft] = useState(
    simulation.state_json.essayDraft ?? "",
  );
  const [essayFinal, setEssayFinal] = useState(
    simulation.state_json.essayFinal ?? "",
  );

  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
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

  const remainingRef = useRef(remaining);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    remainingRef.current = remaining;
  }, [remaining]);

  const totalPages = paginated.pages.length;

  const goToPage = useCallback(
    (targetIdx: number, explicitDir?: "next" | "prev") => {
      const clamped = Math.max(0, Math.min(totalPages - 1, targetIdx));
      let aligned = clamped;
      if (spreadMode && clamped > 0 && clamped % 2 === 0) {
        aligned = clamped - 1;
      }
      if (aligned === pageIndex) return;
      const dir = explicitDir ?? (aligned > pageIndex ? "next" : "prev");
      setFlipDirection(dir);
      setFlipTick((t) => t + 1);
      setPageIndex(aligned);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [pageIndex, spreadMode, totalPages],
  );

  const goNext = useCallback(() => {
    if (spreadMode) {
      if (pageIndex === 0) {
        goToPage(1, "next");
      } else {
        goToPage(pageIndex + 2, "next");
      }
    } else {
      goToPage(pageIndex + 1, "next");
    }
  }, [goToPage, pageIndex, spreadMode]);

  const goPrev = useCallback(() => {
    if (spreadMode) {
      if (pageIndex <= 1) {
        goToPage(0, "prev");
      } else {
        goToPage(pageIndex - 2, "prev");
      }
    } else {
      goToPage(pageIndex - 1, "prev");
    }
  }, [goToPage, pageIndex, spreadMode]);

  // Keyboard navigation (← / →)
  useEffect(() => {
    if (status !== "in_progress") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status, goNext, goPrev]);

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
      bookletTheme: bookletColor,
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
    bookletColor,
  ]);

  // Countdown timer when in_progress
  useEffect(() => {
    if (status !== "in_progress") return;
    const t = window.setInterval(() => {
      setRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Debounced auto-save
  useEffect(() => {
    if (status !== "in_progress") return;
    const handle = window.setTimeout(() => {
      void persistState();
    }, 2500);
    return () => window.clearTimeout(handle);
  }, [persistState, status]);

  // Periodic timer checkpoint every 30s
  useEffect(() => {
    if (status !== "in_progress") return;
    const handle = window.setInterval(() => {
      void persistState();
    }, 30000);
    return () => window.clearInterval(handle);
  }, [persistState, status]);

  const selectOption = useCallback((qId: string, letter: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: letter }));
  }, []);

  const toggleCross = useCallback((qId: string, letter: string) => {
    setCrossed((prev) => {
      const list = prev[qId] ?? [];
      const next = list.includes(letter)
        ? list.filter((l) => l !== letter)
        : [...list, letter];
      return { ...prev, [qId]: next };
    });
  }, []);

  const toggleFlag = useCallback((qId: string) => {
    setFlagged((prev) =>
      prev.includes(qId) ? prev.filter((x) => x !== qId) : [...prev, qId],
    );
  }, []);

  const addHighlight = useCallback((qId: string, text: string) => {
    setHighlights((prev) => {
      const existing = prev[qId] ?? [];
      if (existing.includes(text)) return prev;
      return { ...prev, [qId]: [...existing, text] };
    });
  }, []);

  const currentPage = paginated.pages[pageIndex] ?? null;
  const secondSpreadPage: BookletPage | null =
    spreadMode && pageIndex > 0 ? (paginated.pages[pageIndex + 1] ?? null) : null;

  const visibleQuestionIds = useMemo(() => {
    const ids: string[] = [];
    if (currentPage?.type === "questions") {
      ids.push(...currentPage.allQuestions.map((q) => q.id));
    }
    if (secondSpreadPage?.type === "questions") {
      ids.push(...secondSpreadPage.allQuestions.map((q) => q.id));
    }
    return ids;
  }, [currentPage, secondSpreadPage]);

  const visibleHighlightsCount = visibleQuestionIds.reduce(
    (sum, id) => sum + (highlights[id]?.length ?? 0),
    0,
  );

  const clearVisibleHighlights = () => {
    if (visibleQuestionIds.length === 0) return;
    setHighlights((prev) => {
      const next = { ...prev };
      for (const id of visibleQuestionIds) {
        delete next[id];
      }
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
            <div
              key={b.area}
              className="border border-border rounded-lg p-4 bg-card space-y-1"
            >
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
              {wrongQuestions.length} questões erradas ou em branco podem ir direto
              para sua fila SM-2.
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

  const availableColors = BOOKLET_COLORS_BY_DAY[examDay];

  const renderPage = (page: BookletPage) => {
    if (page.type === "cover") {
      return (
        <BookletCoverPage
          year={examYear}
          day={examDay}
          theme={activeBookletTheme}
          isPaper={isPaper}
          coverPhrase={simulation.cover_phrase}
          examTitle={simulation.exam_title}
          onStart={() => goToPage(1, "next")}
        />
      );
    }

    return (
      <BookletPageView
        page={page}
        year={examYear}
        day={examDay}
        theme={activeBookletTheme}
        isPaper={isPaper}
        twoColumns={twoColumns}
        fontSize={fontSize}
        answers={answers}
        crossed={crossed}
        flagged={flagged}
        highlighterOn={highlighterOn}
        highlights={highlights}
        essayTab={essayTab}
        essayDraft={essayDraft}
        essayFinal={essayFinal}
        essayLines={essayLines}
        onEssayTabChange={setEssayTab}
        onEssayDraftChange={setEssayDraft}
        onEssayFinalChange={setEssayFinal}
        onSelectOption={selectOption}
        onToggleCross={toggleCross}
        onToggleFlag={toggleFlag}
        onAddHighlight={addHighlight}
      />
    );
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col bg-background text-foreground">
      {/* Top Simulation Toolbar */}
      <div className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="font-serif font-medium text-sm text-foreground truncate max-w-[180px] sm:max-w-[240px]">
            {simulation.exam_title}
          </span>

          {hasEssay && paginated.essayProposalPageIndex !== null && (
            <Button
              type="button"
              variant={
                currentPage?.type === "essay_proposal" ||
                currentPage?.type === "essay_draft"
                  ? "default"
                  : "outline"
              }
              size="sm"
              className="h-7 text-xs"
              onClick={() =>
                goToPage(paginated.essayProposalPageIndex ?? 0)
              }
            >
              <PenTool className="w-3 h-3 mr-1" />
              Redação ({essayLines}L)
            </Button>
          )}

          {/* Auto-save indicator */}
          <span className="hidden md:inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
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

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Timer */}
          <div className="flex items-center gap-1.5 font-mono text-xs border border-border rounded px-2 py-1 bg-background text-foreground">
            {!hideTimer && (
              <span className="tabular-nums">{formatTimer(remaining)}</span>
            )}
            <button
              type="button"
              onClick={() => setHideTimer((h) => !h)}
              title={hideTimer ? "Exibir cronômetro" : "Ocultar cronômetro"}
              className="text-muted-foreground hover:text-foreground"
            >
              {hideTimer ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Live Cor do Caderno selector */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                />
              }
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                style={{ backgroundColor: activeBookletTheme.swatchHex }}
              />
              <Palette className="w-3.5 h-3.5 hidden sm:inline" />
              <span className="hidden sm:inline">{activeBookletTheme.label}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {availableColors.map((colorKey) => {
                const cfg = getBookletTheme(colorKey, examDay);
                return (
                  <DropdownMenuItem
                    key={colorKey}
                    onClick={() => setBookletColor(colorKey)}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full border border-black/20"
                        style={{ backgroundColor: cfg.swatchHex }}
                      />
                      Caderno {cfg.cadernoNumber} · {cfg.label}
                    </span>
                    {bookletColor === colorKey && <Check className="w-3.5 h-3.5" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Página Única A4 vs Caderno Aberto (xl+) */}
          <Button
            type="button"
            variant={spreadMode ? "secondary" : "outline"}
            size="sm"
            className="h-8 text-xs hidden xl:inline-flex"
            onClick={() => {
              setSpreadMode((prev) => {
                const next = !prev;
                if (next && pageIndex > 0 && pageIndex % 2 === 0) {
                  setPageIndex(pageIndex - 1);
                }
                return next;
              });
            }}
            title="Alternar entre Página Única A4 e Caderno Aberto (2 páginas)"
          >
            {spreadMode ? (
              <>
                <BookOpen className="w-3.5 h-3.5 mr-1" />
                Caderno Aberto
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5 mr-1" />
                Página A4
              </>
            )}
          </Button>

          {/* 2 Colunas toggle */}
          <Button
            type="button"
            variant={twoColumns ? "secondary" : "outline"}
            size="sm"
            className="h-8 text-xs hidden md:inline-flex"
            onClick={() => setTwoColumns((c) => !c)}
            title="Alternar 2 colunas na página"
          >
            <Columns2 className="w-3.5 h-3.5 mr-1" />
            {twoColumns ? "2 Col" : "1 Col"}
          </Button>

          {/* Highlighter */}
          <Button
            type="button"
            variant={highlighterOn ? "default" : "outline"}
            size="sm"
            className="h-8 text-xs"
            onClick={() => setHighlighterOn((h) => !h)}
            title={
              highlighterOn
                ? "Marca-texto ativo: selecione trechos do texto para grifar"
                : "Ativar marca-texto"
            }
          >
            <Highlighter className="w-3.5 h-3.5 mr-1" />
            <span className="hidden sm:inline">Grifar</span>
          </Button>

          {visibleHighlightsCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-muted-foreground"
              onClick={clearVisibleHighlights}
              title="Limpar grifos desta página"
            >
              <Eraser className="w-3.5 h-3.5" />
            </Button>
          )}

          {/* Font size */}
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

          {/* Paper / Blackout toggle */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={toggleTheme}
            title="Alternar Modo Papel Oficial / Blackout"
          >
            {isPaper ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sun className="w-3.5 h-3.5" />
            )}
          </Button>

          {/* Cartão-Resposta Drawer */}
          <Sheet>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                />
              }
            >
              <LayoutGrid className="w-3.5 h-3.5 mr-1.5" />
              Cartão ({answeredCount}/{questions.length})
            </SheetTrigger>
            <SheetContent className="bg-card border-border w-80 sm:w-96 overflow-y-auto">
              <SheetHeader>
                <SheetTitle className="font-serif">
                  Cartão-Resposta &amp; Navegação
                </SheetTitle>
              </SheetHeader>

              <div className="px-4 py-2 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                  <span>
                    Respondidas: {answeredCount}/{questions.length}
                  </span>
                  <span>Marcadas TRI: {flagged.length}</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => goToPage(0)}
                  >
                    Capa
                  </Button>
                  {hasEssay && paginated.essayProposalPageIndex !== null && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        goToPage(paginated.essayProposalPageIndex ?? 0)
                      }
                    >
                      Proposta Redação
                    </Button>
                  )}
                  {hasEssay && paginated.essayDraftPageIndex !== null && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        goToPage(paginated.essayDraftPageIndex ?? 0)
                      }
                    >
                      Folha Redação ({essayLines}L)
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2 p-4 pt-2">
                {questions.map((q) => {
                  const ans = answers[q.id];
                  const isFlag = flagged.includes(q.id);
                  const targetPage = paginated.questionToPageIndex[q.id] ?? 0;
                  const isOnVisiblePage = visibleQuestionIds.includes(q.id);

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToPage(targetPage)}
                      className={cn(
                        "h-10 rounded border font-mono text-xs flex flex-col items-center justify-center relative transition-colors",
                        isOnVisiblePage && "ring-2 ring-primary",
                        ans
                          ? "bg-primary/20 border-primary text-foreground font-semibold"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span>{String(q.number).padStart(2, "0")}</span>
                      <span className="text-[10px] font-semibold">
                        {ans ?? "·"}
                      </span>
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

      {/* Paginated Booklet Stage (NO infinite scroll) */}
      <div
        className="relative flex-1 px-2 sm:px-6 py-4 sm:py-6 flex flex-col items-center"
        onTouchStart={(e) => {
          touchStartX.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const delta = endX - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(delta) > 60) {
            if (delta < 0) goNext();
            else goPrev();
          }
        }}
      >
        {/* Edge Click Navigation Zones (desktop) */}
        {pageIndex > 0 && (
          <button
            type="button"
            aria-label="Página anterior"
            onClick={goPrev}
            className="hidden lg:flex fixed left-2 top-1/2 -translate-y-1/2 z-10 w-10 h-24 items-center justify-center rounded-full bg-card/80 border border-border/70 text-muted-foreground hover:text-foreground hover:bg-card shadow-sm opacity-60 hover:opacity-100 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {(spreadMode ? pageIndex + 2 < totalPages : pageIndex + 1 < totalPages) && (
          <button
            type="button"
            aria-label="Próxima página"
            onClick={goNext}
            className="hidden lg:flex fixed right-2 top-1/2 -translate-y-1/2 z-10 w-10 h-24 items-center justify-center rounded-full bg-card/80 border border-border/70 text-muted-foreground hover:text-foreground hover:bg-card shadow-sm opacity-60 hover:opacity-100 transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        <div
          className={cn(
            "booklet-stage w-full mx-auto",
            spreadMode && pageIndex > 0 ? "max-w-[1440px]" : "max-w-[920px]",
          )}
        >
          <div
            key={`${pageIndex}-${flipTick}`}
            className={cn(
              "booklet-sheet",
              flipDirection === "next" && "booklet-flip-next",
              flipDirection === "prev" && "booklet-flip-prev",
              spreadMode && secondSpreadPage
                ? "grid xl:grid-cols-2 gap-4 items-stretch"
                : "w-full",
            )}
          >
            {currentPage && renderPage(currentPage)}
            {secondSpreadPage && (
              <div className="hidden xl:block">
                {renderPage(secondSpreadPage)}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Pagination Bar */}
        <div className="w-full max-w-[920px] mt-4 flex items-center justify-between gap-3 px-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pageIndex === 0}
            onClick={goPrev}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Anterior
          </Button>

          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span>
              Página{" "}
              <strong className="text-foreground">{pageIndex + 1}</strong>
              {secondSpreadPage ? `–${pageIndex + 2}` : ""} de {totalPages}
            </span>
            <span className="hidden sm:inline opacity-60">· Use ← / →</span>
          </div>

          {pageIndex + (secondSpreadPage ? 2 : 1) >= totalPages ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setConfirmOpen(true)}
            >
              Revisar e Entregar Prova
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={goNext}>
              Próxima
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          )}
        </div>
      </div>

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
                <span className="text-foreground font-semibold">
                  {flagged.length}
                </span>
              </div>
            )}
            {hasEssay && (
              <div className="flex justify-between font-mono text-xs border-b border-border pb-2">
                <span>Redação (definitiva)</span>
                <span className="text-foreground font-semibold">
                  {essayLines} linhas
                </span>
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
