"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Highlighter,
  LayoutGrid,
  Minus,
  Moon,
  MousePointer2,
  Palette,
  Pen,
  PenTool,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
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
  getBookletTheme,
  normalizeBookletThemeKey,
  type BookletThemeKey,
} from "@/lib/booklet/themes";
import type { BookletStroke } from "@/lib/workspace/types";
import { useFolioTheme } from "@/components/shared/ThemeProvider";
import {
  BookletAnnotationLayer,
  type AnnotationTool,
} from "@/components/simulation/BookletAnnotationLayer";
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
    drawingsByPage?: Record<string, BookletStroke[]>;
    fontScale?: number;
    currentPage?: number;
    essayDraft?: string;
    essayFinal?: string;
    coherencePct?: number;
    bookletTheme?: BookletThemeKey;
    customEssayTheme?: string | null;
    customEssaySupportingTexts?: EssaySupportingText[] | null;
  };
}

const ALL_BOOKLET_COLORS: BookletThemeKey[] = [
  "azul",
  "amarelo",
  "branco",
  "rosa",
  "verde",
  "cinza",
];

const PEN_COLORS = [
  { id: "ink", label: "Preta", hex: "#141413" },
  { id: "blue", label: "Azul", hex: "#2563EB" },
  { id: "red", label: "Vermelha", hex: "#DC2626" },
] as const;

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
      typeof simulation.state_json.currentPage === "number" &&
      simulation.state_json.currentPage >= 0 &&
      simulation.state_json.currentPage < paginated.pages.length
    ) {
      return simulation.state_json.currentPage;
    }
    if (
      simulation.mode === "oficial_dia1" &&
      simulation.essay_order === "inicio" &&
      paginated.essayProposalPageIndex !== null
    ) {
      return paginated.essayProposalPageIndex;
    }
    return 0;
  });

  const [lastQuestionPageIndex, setLastQuestionPageIndex] = useState<number>(1);
  const [flipDirection, setFlipDirection] = useState<"next" | "prev" | null>(null);
  const [flipTick, setFlipTick] = useState(0);

  // Desktop lg+ defaults to Caderno Aberto (2 sheets side-by-side)
  const [isDesktopLg, setIsDesktopLg] = useState(true);
  const [spreadPref, setSpreadPref] = useState(true);
  const spreadMode = isDesktopLg && spreadPref;

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopLg(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Font scale (0.85 .. 1.35, step 0.10)
  const [fontScale, setFontScale] = useState<number>(() => {
    const saved = simulation.state_json.fontScale;
    if (typeof saved === "number" && saved >= 0.85 && saved <= 1.35) {
      return Math.round(saved * 100) / 100;
    }
    return 1;
  });

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  // Annotation tools
  const [tool, setTool] = useState<AnnotationTool>("pointer");
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [drawingsByPage, setDrawingsByPage] = useState<
    Record<string, BookletStroke[]>
  >(() => simulation.state_json.drawingsByPage ?? {});
  const [undoStack, setUndoStack] = useState<
    Array<{ pageKey: string; stroke: BookletStroke }>
  >([]);

  const [hideTimer, setHideTimer] = useState(false);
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

      const leavingPage = paginated.pages[pageIndex];
      if (
        leavingPage &&
        leavingPage.type !== "essay_proposal" &&
        leavingPage.type !== "essay_draft"
      ) {
        setLastQuestionPageIndex(pageIndex);
      }

      const dir = explicitDir ?? (aligned > pageIndex ? "next" : "prev");
      setFlipDirection(dir);
      setFlipTick((t) => t + 1);
      setPageIndex(aligned);
    },
    [pageIndex, paginated.pages, spreadMode, totalPages],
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

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const stepZoom = useCallback((delta: number) => {
    setZoom((prev) => {
      const next = Math.max(0.75, Math.min(2.5, Math.round((prev + delta) * 100) / 100));
      if (next <= 1) {
        setPan({ x: 0, y: 0 });
      }
      return next;
    });
  }, []);

  // Mouse wheel zoom (non-passive listener so preventDefault works cleanly)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || status !== "in_progress") return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 0.12 : -0.12;
      stepZoom(factor);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [status, stepZoom]);

  // Add / Remove / Undo strokes
  const handleAddStroke = useCallback(
    (pageNumber: number, stroke: BookletStroke) => {
      const key = String(pageNumber);
      setDrawingsByPage((prev) => ({
        ...prev,
        [key]: [...(prev[key] ?? []), stroke],
      }));
      setUndoStack((prev) => [...prev.slice(-39), { pageKey: key, stroke }]);
    },
    [],
  );

  const handleRemoveStroke = useCallback(
    (pageNumber: number, strokeId: string) => {
      const key = String(pageNumber);
      setDrawingsByPage((prev) => {
        const list = prev[key] ?? [];
        const filtered = list.filter((s) => s.id !== strokeId);
        if (filtered.length === list.length) return prev;
        return { ...prev, [key]: filtered };
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setDrawingsByPage((drawPrev) => ({
        ...drawPrev,
        [last.pageKey]: (drawPrev[last.pageKey] ?? []).filter(
          (s) => s.id !== last.stroke.id,
        ),
      }));
      return prev.slice(0, -1);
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

  const handleClearVisiblePage = useCallback(() => {
    const pageKeys: string[] = [];
    if (currentPage) pageKeys.push(String(currentPage.pageNumber));
    if (secondSpreadPage) pageKeys.push(String(secondSpreadPage.pageNumber));

    if (pageKeys.length > 0) {
      setDrawingsByPage((prev) => {
        const next = { ...prev };
        for (const k of pageKeys) {
          delete next[k];
        }
        return next;
      });
    }

    if (visibleQuestionIds.length > 0) {
      setHighlights((prev) => {
        const next = { ...prev };
        for (const id of visibleQuestionIds) {
          delete next[id];
        }
        return next;
      });
    }
  }, [currentPage, secondSpreadPage, visibleQuestionIds]);

  // Keyboard navigation (← / →) and Undo (Ctrl+Z)
  useEffect(() => {
    if (status !== "in_progress") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === "TEXTAREA" || target?.tagName === "INPUT") {
          return;
        }
        e.preventDefault();
        handleUndo();
        return;
      }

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
  }, [status, goNext, goPrev, handleUndo]);

  const persistState = useCallback(async () => {
    if (status !== "in_progress") return;
    setSaveStatus("saving");
    const payload = {
      questionIds: simulation.state_json.questionIds,
      answers,
      crossed,
      flagged,
      highlights,
      drawingsByPage,
      fontScale,
      currentPage: pageIndex,
      essayDraft,
      essayFinal,
      bookletTheme: bookletColor,
      customEssayTheme: simulation.state_json.customEssayTheme ?? null,
      customEssaySupportingTexts:
        simulation.state_json.customEssaySupportingTexts ?? null,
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
    simulation.state_json.customEssayTheme,
    simulation.state_json.customEssaySupportingTexts,
    answers,
    crossed,
    flagged,
    highlights,
    drawingsByPage,
    fontScale,
    pageIndex,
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
        highlights,
        drawingsByPage,
        fontScale,
        currentPage: pageIndex,
        bookletTheme: bookletColor,
        customEssayTheme: simulation.state_json.customEssayTheme ?? null,
        customEssaySupportingTexts:
          simulation.state_json.customEssaySupportingTexts ?? null,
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
      <div className="h-dvh overflow-y-auto folio-scroll">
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
      </div>
    );
  }

  const isEssayPage =
    currentPage?.type === "essay_proposal" || currentPage?.type === "essay_draft";

  const handleCloseEssay = () => {
    const safeIdx =
      lastQuestionPageIndex > 0 && lastQuestionPageIndex < totalPages
        ? lastQuestionPageIndex
        : 1;
    goToPage(safeIdx);
  };

  const renderPage = (page: BookletPage) => {
    const pageKey = String(page.pageNumber);
    const annotationLayer = (
      <BookletAnnotationLayer
        pageNumber={page.pageNumber}
        tool={tool}
        penColor={penColor}
        highlighterColor="#FACC15"
        isPaper={isPaper}
        strokes={drawingsByPage[pageKey] ?? []}
        onAddStroke={handleAddStroke}
        onRemoveStroke={handleRemoveStroke}
      />
    );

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
          annotationLayer={annotationLayer}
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
        twoColumns={!spreadMode || page.type === "essay_proposal"}
        answers={answers}
        crossed={crossed}
        flagged={flagged}
        highlighterOn={tool === "pointer"}
        highlights={highlights}
        essayTab={essayTab}
        essayDraft={essayDraft}
        essayFinal={essayFinal}
        essayLines={essayLines}
        onEssayTabChange={setEssayTab}
        onEssayDraftChange={setEssayDraft}
        onEssayFinalChange={setEssayFinal}
        onCloseEssay={handleCloseEssay}
        onSelectOption={selectOption}
        onToggleCross={toggleCross}
        onToggleFlag={toggleFlag}
        onAddHighlight={addHighlight}
        annotationLayer={annotationLayer}
      />
    );
  };

  const sheetSizeClass =
    spreadMode && secondSpreadPage
      ? "w-[min(calc((100dvh-76px)*210/297),calc(50vw-28px))] h-[calc(100dvh-76px)] max-h-[calc(100dvh-76px)] aspect-[210/297]"
      : "w-[min(calc((100dvh-76px)*210/297),calc(100vw-20px))] h-[calc(100dvh-76px)] max-h-[calc(100dvh-76px)] aspect-[210/297]";

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-background text-foreground select-none">
      {/* Minimalist 44px (h-11) Top Bar */}
      <header className="h-11 shrink-0 border-b border-border bg-card/95 backdrop-blur px-2.5 sm:px-4 flex items-center justify-between gap-2 overflow-x-auto folio-scroll">
        {/* Left: Exit + Title + Color */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/simulados"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            title="Sair / Cancelar simulado"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sair</span>
          </Link>

          <span className="font-serif font-medium text-xs sm:text-sm text-foreground truncate max-w-[130px] xl:max-w-[200px]">
            {simulation.exam_title}
          </span>

          {/* Cor do Caderno */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="px-2 gap-1"
                  title="Cor do Caderno"
                />
              }
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                style={{ backgroundColor: activeBookletTheme.swatchHex }}
              />
              <Palette className="w-3 h-3 hidden xl:inline" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              {ALL_BOOKLET_COLORS.map((colorKey) => {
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
                      {cfg.label}
                    </span>
                    {bookletColor === colorKey && <Check className="w-3.5 h-3.5" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Save Status */}
          <span className="hidden xl:inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground pl-1">
            {saveStatus === "saving" && "Salvando..."}
            {saveStatus === "saved" && (
              <>
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                Salvo
              </>
            )}
            {saveStatus === "error" && (
              <button
                type="button"
                onClick={() => void persistState()}
                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 underline"
              >
                <CloudOff className="w-3 h-3" />
                Salvar
              </button>
            )}
          </span>
        </div>

        {/* Center: Drawing & Annotation Tools + Font + Zoom */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Pointer / Pen / Highlighter / Eraser */}
          <div className="flex items-center border border-border rounded-lg p-0.5 bg-background">
            <button
              type="button"
              onClick={() => setTool("pointer")}
              title="Ponteiro (marcar alternativas e riscar)"
              className={cn(
                "h-7 px-2 rounded-md text-xs flex items-center gap-1 transition-colors",
                tool === "pointer"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setTool("pen")}
              title="Caneta livre"
              className={cn(
                "h-7 px-2 rounded-md text-xs flex items-center gap-1 transition-colors",
                tool === "pen"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Pen className="w-3.5 h-3.5" />
            </button>

            {tool === "pen" && (
              <div className="flex items-center gap-1 px-1 border-l border-border ml-0.5">
                {PEN_COLORS.map((c) => {
                  const displayHex =
                    c.id === "ink" && !isPaper ? "#FAFAFA" : c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      title={`Caneta ${c.label}`}
                      onClick={() => setPenColor(c.hex)}
                      className={cn(
                        "w-3.5 h-3.5 rounded-full border transition-transform",
                        penColor === c.hex
                          ? "scale-115 ring-2 ring-primary/60 border-white"
                          : "border-border opacity-75 hover:opacity-100",
                      )}
                      style={{ backgroundColor: displayHex }}
                    />
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setTool("highlighter")}
              title="Marca-texto livre"
              className={cn(
                "h-7 px-2 rounded-md text-xs flex items-center gap-1 transition-colors",
                tool === "highlighter"
                  ? "bg-amber-400 text-black"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Highlighter className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setTool("eraser")}
              title="Borracha (clique no traço para apagar)"
              className={cn(
                "h-7 px-2 rounded-md text-xs flex items-center gap-1 transition-colors",
                tool === "eraser"
                  ? "bg-destructive text-white"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Desfazer traço (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={handleClearVisiblePage}
            title="Limpar anotações da página"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>

          <span className="h-4 w-px bg-border mx-0.5 hidden sm:inline-block" />

          {/* Font Scale A- / A+ */}
          <div className="hidden sm:flex items-center border border-border rounded-lg bg-background">
            <button
              type="button"
              onClick={() =>
                setFontScale((s) =>
                  Math.max(0.85, Math.round((s - 0.1) * 100) / 100),
                )
              }
              disabled={fontScale <= 0.85}
              title="Diminuir fonte"
              className="h-7 px-1.5 text-[11px] font-mono text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              A-
            </button>
            <span className="text-[10px] font-mono px-1 text-muted-foreground">
              {Math.round(fontScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setFontScale((s) =>
                  Math.min(1.35, Math.round((s + 0.1) * 100) / 100),
                )
              }
              disabled={fontScale >= 1.35}
              title="Aumentar fonte"
              className="h-7 px-1.5 text-[11px] font-mono text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              A+
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="hidden md:flex items-center border border-border rounded-lg bg-background">
            <button
              type="button"
              onClick={() => stepZoom(-0.15)}
              title="Diminuir zoom"
              className="h-7 px-1.5 text-muted-foreground hover:text-foreground"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              title="Resetar Zoom (100%)"
              className="h-7 px-1.5 text-[10px] font-mono text-foreground hover:bg-muted/60"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => stepZoom(0.15)}
              title="Aumentar zoom"
              className="h-7 px-1.5 text-muted-foreground hover:text-foreground"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
              <button
                type="button"
                onClick={resetZoom}
                title="Resetar Zoom (100%)"
                className="h-7 px-1.5 text-primary hover:bg-muted/60 border-l border-border"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Spread / Theme / Timer / Essay / Answer Sheet / Finish */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Caderno Aberto / Página Única (lg+) */}
          <Button
            type="button"
            variant={spreadMode ? "secondary" : "outline"}
            size="sm"
            className="hidden lg:inline-flex px-2"
            onClick={() => {
              setSpreadPref((prev) => {
                const next = !prev;
                if (next && pageIndex > 0 && pageIndex % 2 === 0) {
                  setPageIndex(pageIndex - 1);
                }
                return next;
              });
            }}
            title={
              spreadMode
                ? "Mudar para Página Única"
                : "Mudar para Caderno Aberto (2 páginas)"
            }
          >
            {spreadMode ? (
              <BookOpen className="w-3.5 h-3.5" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
          </Button>

          {/* Paper / Blackout Toggle */}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={toggleTheme}
            title="Alternar Modo Papel Oficial / Blackout"
          >
            {isPaper ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sun className="w-3.5 h-3.5" />
            )}
          </Button>

          {/* Timer */}
          <div className="flex items-center gap-1 font-mono text-xs border border-border rounded-lg px-2 h-8 bg-background text-foreground">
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

          {/* Essay Shortcut */}
          {hasEssay && paginated.essayProposalPageIndex !== null && (
            <Button
              type="button"
              variant={isEssayPage ? "default" : "outline"}
              size="sm"
              className="px-2.5"
              onClick={() => {
                if (isEssayPage) {
                  handleCloseEssay();
                } else {
                  goToPage(paginated.essayProposalPageIndex ?? 0);
                }
              }}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">
                {isEssayPage ? "Voltar às Questões" : `Redação (${essayLines}L)`}
              </span>
            </Button>
          )}

          {/* Cartão-Resposta Drawer */}
          <Sheet>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="px-2.5"
                />
              }
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                Cartão ({answeredCount}/{questions.length})
              </span>
            </SheetTrigger>
            <SheetContent className="bg-card border-border w-80 sm:w-96 overflow-y-auto folio-scroll">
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
                    onClick={() => goToPage(0)}
                  >
                    Capa
                  </Button>
                  {hasEssay && paginated.essayProposalPageIndex !== null && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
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
                        "h-10 rounded-lg border font-mono text-xs flex flex-col items-center justify-center relative transition-colors",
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
            disabled={finishing}
            onClick={() => setConfirmOpen(true)}
          >
            Entregar
          </Button>
        </div>
      </header>

      {timeAlert && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-1 text-xs text-center font-mono text-amber-900 dark:text-amber-300 flex items-center justify-center gap-2 shrink-0">
          <AlertCircle className="w-3.5 h-3.5" />
          {timeAlert}
        </div>
      )}

      {/* Fixed-Height Immersive Booklet Stage */}
      <div
        ref={stageRef}
        style={
          {
            "--booklet-font-scale": fontScale,
          } as React.CSSProperties
        }
        onPointerDown={(e) => {
          if (zoom <= 1 || tool !== "pointer") return;
          const target = e.target as HTMLElement;
          if (target.closest("button, a, textarea, input, [role='button']")) {
            return;
          }
          isPanningRef.current = true;
          panStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            panX: pan.x,
            panY: pan.y,
          };
        }}
        onPointerMove={(e) => {
          if (!isPanningRef.current) return;
          const dx = e.clientX - panStartRef.current.x;
          const dy = e.clientY - panStartRef.current.y;
          setPan({
            x: panStartRef.current.panX + dx,
            y: panStartRef.current.panY + dy,
          });
        }}
        onPointerUp={() => {
          isPanningRef.current = false;
        }}
        onPointerCancel={() => {
          isPanningRef.current = false;
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchStartDistRef.current = Math.hypot(dx, dy);
            pinchStartZoomRef.current = zoom;
            touchStartX.current = null;
          } else if (e.touches.length === 1 && tool === "pointer" && zoom <= 1) {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchStartDistRef.current) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const ratio = dist / pinchStartDistRef.current;
            const next = Math.max(
              0.75,
              Math.min(2.5, Math.round(pinchStartZoomRef.current * ratio * 100) / 100),
            );
            setZoom(next);
            if (next <= 1) setPan({ x: 0, y: 0 });
          }
        }}
        onTouchEnd={(e) => {
          if (e.touches.length < 2) {
            pinchStartDistRef.current = null;
          }
          if (touchStartX.current !== null && e.changedTouches.length === 1) {
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const delta = endX - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(delta) > 60) {
              if (delta < 0) goNext();
              else goPrev();
            }
          }
        }}
        className={cn(
          "relative flex-1 min-h-0 overflow-hidden flex items-center justify-center px-2 py-2 bg-muted/25",
          zoom > 1 && tool === "pointer" && "cursor-grab active:cursor-grabbing",
        )}
      >
        {/* Edge Click Navigation Zones (desktop) */}
        {pageIndex > 0 && (
          <button
            type="button"
            aria-label="Página anterior"
            onClick={goPrev}
            className="hidden lg:flex fixed left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-20 items-center justify-center rounded-full bg-card/85 border border-border text-muted-foreground hover:text-foreground hover:bg-card shadow-sm opacity-65 hover:opacity-100 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {(spreadMode ? pageIndex + 2 < totalPages : pageIndex + 1 < totalPages) && (
          <button
            type="button"
            aria-label="Próxima página"
            onClick={goNext}
            className="hidden lg:flex fixed right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-20 items-center justify-center rounded-full bg-card/85 border border-border text-muted-foreground hover:text-foreground hover:bg-card shadow-sm opacity-65 hover:opacity-100 transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        {/* GPU Zoom & Pan Wrapper */}
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: "center center",
          }}
          className="booklet-stage transition-transform duration-75 ease-out will-change-transform"
        >
          <div
            key={`${pageIndex}-${flipTick}`}
            className={cn(
              "booklet-sheet flex items-center justify-center gap-3",
              flipDirection === "next" && "booklet-flip-next",
              flipDirection === "prev" && "booklet-flip-prev",
            )}
          >
            {currentPage && (
              <div className={cn(sheetSizeClass, "shrink-0")}>
                {renderPage(currentPage)}
              </div>
            )}
            {secondSpreadPage && (
              <div className={cn(sheetSizeClass, "hidden lg:block shrink-0")}>
                {renderPage(secondSpreadPage)}
              </div>
            )}
          </div>
        </div>

        {/* Floating Bottom Page Indicator Pill */}
        <div className="fixed bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full border border-border bg-card/90 backdrop-blur px-3 py-1 shadow-sm text-xs font-mono">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={goPrev}
            className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
            aria-label="Página anterior"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-muted-foreground">
            <strong className="text-foreground">{pageIndex + 1}</strong>
            {secondSpreadPage ? `–${pageIndex + 2}` : ""} / {totalPages}
          </span>
          <button
            type="button"
            disabled={
              spreadMode
                ? pageIndex + 2 >= totalPages
                : pageIndex + 1 >= totalPages
            }
            onClick={goNext}
            className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
            aria-label="Próxima página"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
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
