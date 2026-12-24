"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import katex from "katex";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  FunctionSquare,
  Globe,
  Layers,
  Plus,
  RotateCw,
  Scissors,
  Sparkles,
  X,
} from "lucide-react";
import {
  createFlashcardFromQuestion,
  getQuestionStudySupport,
  saveFeynmanNote,
  submitAnswer,
  toggleFavorite,
  updateErrorReason,
  type StudySupportFlashcard,
  type StudySupportFormula,
} from "@/app/actions/study";
import { addFlashcardToQueue } from "@/app/actions/review";
import { formatQuestion } from "@/lib/questions/format-question";
import { useWorkspace } from "@/lib/store/workspace-store";
import { MarkdownMath } from "@/components/shared/MarkdownMath";
import { QuestionImage } from "@/components/shared/QuestionImage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface StudyQuestion {
  id: string;
  number: number;
  area: "LC" | "CH" | "CN" | "MT";
  discipline: string;
  topic: string;
  language: string | null;
  context_md: string;
  statement_md: string;
  alternatives_json: Array<{
    letter: string;
    text: string;
    file: string | null;
    isCorrect: boolean;
  }>;
  correct_option: string | null;
  is_annulled: boolean;
  images_json: string[];
  incidence_weight: number;
  exam_year: number;
  application_type: string;
}

interface ExplanationData {
  raio_x: {
    disciplina: string;
    assunto: string;
    habilidade_inep: string;
    nivel_dificuldade: string;
  };
  leitura_estrategica: string;
  resolucao_passo_a_passo: string;
  analise_distratores: Record<"A" | "B" | "C" | "D" | "E", string>;
  pilula_teoria: string;
}

interface StudyFilters {
  area: string;
  year: string;
  topic: string;
  mode: "random" | "recent" | "incidence";
  status: "all" | "unanswered" | "wrong" | "guessed" | "favorite";
  onlyPreferredLang: boolean;
}

interface StudyWorkspaceProps {
  questions: StudyQuestion[];
  availableTopics: string[];
  answeredIds: string[];
  wrongIds: string[];
  guessedIds: string[];
  favoriteIds: string[];
  cachedExplanationIds: string[];
  aiEnabled: boolean;
}

const CONFIDENCE_OPTIONS = [
  { id: "certeza" as const, key: "1", label: "Certeza" },
  { id: "duvida_chute" as const, key: "2", label: "Dúvida / Chute" },
  { id: "nao_sabia" as const, key: "3", label: "Não sabia" },
];

const ERROR_REASONS = [
  { id: "base_teorica" as const, label: "Base teórica" },
  { id: "interpretacao" as const, label: "Interpretação" },
  { id: "distrator_pegadinha" as const, label: "Pegadinha" },
  { id: "atencao_calculo" as const, label: "Atenção / Cálculo" },
  { id: "tempo" as const, label: "Tempo" },
];

const OPTION_COLORS: Record<
  "A" | "B" | "C" | "D" | "E",
  { badge: string; badgeSelected: string; rowSelected: string }
> = {
  A: {
    badge: "bg-[#1450F5]/12 text-[#1450F5] dark:text-[#3B82F6] border-[#1450F5]/30",
    badgeSelected: "bg-[#1450F5] text-white border-[#1450F5]",
    rowSelected: "border-[#1450F5]/60 bg-[#1450F5]/[0.06] ring-1 ring-[#1450F5]/25",
  },
  B: {
    badge: "bg-[#00B517]/12 text-[#00B517] border-[#00B517]/30",
    badgeSelected: "bg-[#00B517] text-white border-[#00B517]",
    rowSelected: "border-[#00B517]/60 bg-[#00B517]/[0.06] ring-1 ring-[#00B517]/25",
  },
  C: {
    badge: "bg-[#D97706]/12 text-[#D97706] border-[#D97706]/30",
    badgeSelected: "bg-[#D97706] text-white border-[#D97706]",
    rowSelected: "border-[#D97706]/60 bg-[#D97706]/[0.06] ring-1 ring-[#D97706]/25",
  },
  D: {
    badge: "bg-[#EF4444]/12 text-[#EF4444] border-[#EF4444]/30",
    badgeSelected: "bg-[#EF4444] text-white border-[#EF4444]",
    rowSelected: "border-[#EF4444]/60 bg-[#EF4444]/[0.06] ring-1 ring-[#EF4444]/25",
  },
  E: {
    badge: "bg-[#7C3AED]/12 text-[#7C3AED] border-[#7C3AED]/30",
    badgeSelected: "bg-[#7C3AED] text-white border-[#7C3AED]",
    rowSelected: "border-[#7C3AED]/60 bg-[#7C3AED]/[0.06] ring-1 ring-[#7C3AED]/25",
  },
};

function InlineKatex({ latex }: { latex: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, { displayMode: true, throwOnError: false });
    } catch {
      return latex;
    }
  }, [latex]);

  return (
    <div
      className="overflow-x-auto py-1 text-foreground"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface QuestionStudyPanelProps {
  current: StudyQuestion;
  index: number;
  totalCount: number;
  initialFavorite: boolean;
  hasCachedAi: boolean;
  aiEnabled: boolean;
  onPrev: () => void;
  onNext: () => void;
  onAnswered: (summary: {
    question: StudyQuestion;
    isCorrect: boolean;
    confidence: "certeza" | "duvida_chute" | "nao_sabia";
    isFavorite: boolean;
  }) => void;
}

function QuestionStudyPanel({
  current,
  index,
  totalCount,
  initialFavorite,
  hasCachedAi,
  aiEnabled,
  onPrev,
  onNext,
  onAnswered,
}: QuestionStudyPanelProps) {
  const [selected, setSelected] = useState<"A" | "B" | "C" | "D" | "E" | null>(null);
  const [crossed, setCrossed] = useState<Set<string>>(new Set());
  const [confidence, setConfidence] = useState<"certeza" | "duvida_chute" | "nao_sabia">("certeza");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    answerId: string;
    isCorrect: boolean;
    correctOption: string | null;
    isAnnulled: boolean;
  } | null>(null);
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [isFav, setIsFav] = useState(initialFavorite);
  const [postTab, setPostTab] = useState<"apoio" | "nota" | "ia">("apoio");

  // Support from local catalog (100% AI-free)
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportFormulas, setSupportFormulas] = useState<StudySupportFormula[]>([]);
  const [supportFlashcards, setSupportFlashcards] = useState<StudySupportFlashcard[]>([]);
  const [flippedCards, setFlippedCards] = useState<Set<string>>(new Set());
  const [queuedFlashcards, setQueuedFlashcards] = useState<Set<string>>(new Set());

  // Optional AI Explanation
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<{
    data: ExplanationData;
    cached: boolean;
    modelVersion: string;
  } | null>(null);

  // Feynman note & Flashcard modal
  const [feynman, setFeynman] = useState("");
  const [feynmanSaving, setFeynmanSaving] = useState(false);
  const [feynmanSaved, setFeynmanSaved] = useState(false);
  const [fcOpen, setFcOpen] = useState(false);
  const [fcFront, setFcFront] = useState("");
  const [fcBack, setFcBack] = useState("");
  const [fcSaving, setFcSaving] = useState(false);
  const [fcSaved, setFcSaved] = useState(false);

  const { data: workspaceData, addReviewItemsLocal } = useWorkspace();
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const formatted = useMemo(
    () =>
      formatQuestion({
        context_md: current.context_md,
        statement_md: current.statement_md,
      }),
    [current.context_md, current.statement_md],
  );

  const handleConfirm = useCallback(async () => {
    if (!selected || result || submitting) return;
    setSubmitting(true);
    const elapsed =
      startedAtRef.current > 0
        ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        : 1;

    try {
      const res = await submitAnswer({
        questionId: current.id,
        selectedOption: selected,
        confidenceLevel: confidence,
        timeSpentSeconds: elapsed,
      });
      setResult(res);
      onAnswered({
        question: current,
        isCorrect: res.isCorrect,
        confidence,
        isFavorite: isFav,
      });

      setSupportLoading(true);
      try {
        const support = await getQuestionStudySupport({
          area: current.area,
          discipline: current.discipline,
          topic: current.topic,
        });
        setSupportFormulas(support.formulas);
        setSupportFlashcards(support.flashcards);
      } catch {
        setSupportFormulas([]);
        setSupportFlashcards([]);
      } finally {
        setSupportLoading(false);
      }
    } finally {
      setSubmitting(false);
    }
  }, [selected, result, submitting, current, confidence, isFav, onAnswered]);

  // Keyboard shortcuts: A-E, 1-3, Enter, ArrowRight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (fcOpen) return;

      const key = e.key.toUpperCase();
      if (!result) {
        if (key === "A" || key === "B" || key === "C" || key === "D" || key === "E") {
          const exists = current.alternatives_json.some(
            (a) => a.letter.toUpperCase() === key,
          );
          if (exists) {
            e.preventDefault();
            setSelected(key as "A" | "B" | "C" | "D" | "E");
          }
          return;
        }
        if (e.key === "1") {
          e.preventDefault();
          setConfidence("certeza");
          return;
        }
        if (e.key === "2") {
          e.preventDefault();
          setConfidence("duvida_chute");
          return;
        }
        if (e.key === "3") {
          e.preventDefault();
          setConfidence("nao_sabia");
          return;
        }
        if (e.key === "Enter" && selected) {
          e.preventDefault();
          void handleConfirm();
          return;
        }
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        onNext();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current.alternatives_json, fcOpen, handleConfirm, onNext, result, selected]);

  const toggleCross = (letter: string) => {
    setCrossed((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const handleToggleFav = async () => {
    const next = !isFav;
    setIsFav(next);
    if (result?.answerId) {
      await toggleFavorite(result.answerId, next);
    }
  };

  const handleSelectErrorReason = async (
    reason:
      | "base_teorica"
      | "interpretacao"
      | "distrator_pegadinha"
      | "atencao_calculo"
      | "tempo",
  ) => {
    if (!result) return;
    setErrorReason(reason);
    await updateErrorReason({ answerId: result.answerId, errorReason: reason });
  };

  const handleSaveFeynman = async () => {
    if (!result || !feynman.trim()) return;
    setFeynmanSaving(true);
    try {
      await saveFeynmanNote(result.answerId, feynman);
      setFeynmanSaved(true);
    } finally {
      setFeynmanSaving(false);
    }
  };

  const handleExplain = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: current.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Falha ao carregar explicação.");
      setExplanation({
        data: json.explanation,
        cached: Boolean(json.cached),
        modelVersion: json.modelVersion,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Erro ao consultar IA.");
    } finally {
      setAiLoading(false);
    }
  };

  const openFlashcardModal = () => {
    setFcFront(
      `(${current.exam_year} · ${current.discipline}) ${current.topic}: Qual é o conceito central cobrado?`,
    );
    setFcBack(
      feynman.trim().length > 0
        ? `Gabarito ${current.correct_option ?? "-"}.\n\n${feynman.trim()}`
        : `Gabarito oficial: ${current.correct_option ?? "-"}.\n\n${current.statement_md}`,
    );
    setFcSaved(false);
    setFcOpen(true);
  };

  const handleCreateFlashcard = async () => {
    if (!fcFront.trim() || !fcBack.trim()) return;
    setFcSaving(true);
    try {
      await createFlashcardFromQuestion({
        questionId: current.id,
        area: current.area,
        discipline: current.discipline,
        topic: current.topic,
        frontMd: fcFront,
        backMd: fcBack,
      });
      setFcSaved(true);
      setTimeout(() => setFcOpen(false), 600);
    } finally {
      setFcSaving(false);
    }
  };

  const showAiTab = aiEnabled || hasCachedAi;

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full min-h-0">
        {/* Left column (55% -> 7/12): Question context & statement */}
        <section className="lg:col-span-7 h-full overflow-y-auto folio-scroll rounded-xl border border-border bg-card p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-foreground">
                ENEM {current.exam_year} · Q{current.number} · {current.discipline}
              </span>
              <span className="text-muted-foreground/60">·</span>
              <span className="text-muted-foreground">{current.topic}</span>
              {current.language && (
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">
                  {current.language}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleFav}
                className={cn(
                  "h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer",
                  isFav
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                title={isFav ? "Remover dos favoritos" : "Favoritar questão"}
              >
                <Bookmark className={cn("w-4 h-4", isFav && "fill-current")} />
              </button>
              <span className="font-mono text-xs text-muted-foreground px-1.5">
                {index + 1}/{totalCount}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index === 0}
                onClick={onPrev}
                aria-label="Questão anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index >= totalCount - 1}
                onClick={onNext}
                aria-label="Próxima questão"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Context text */}
          {formatted.paragraphs.length > 0 && (
            <div className="space-y-3 text-[15px] leading-relaxed text-foreground/90">
              {formatted.paragraphs.map((paragraph, idx) => (
                <MarkdownMath key={idx} content={paragraph} className="prose-p:my-0" />
              ))}
            </div>
          )}

          {/* Question images */}
          {Array.isArray(current.images_json) &&
            current.images_json.map((imgUrl, idx) => (
              <QuestionImage
                key={`${current.id}-img-${idx}`}
                src={imgUrl}
                alt={`Imagem ${idx + 1} — ENEM ${current.exam_year} Q${current.number}`}
              />
            ))}

          {/* Auto-detected bibliographic references */}
          {formatted.references.length > 0 && (
            <div className="space-y-0.5 text-xs text-muted-foreground/70 text-right leading-relaxed">
              {formatted.references.map((ref, idx) => (
                <p key={idx} className="break-words">
                  {ref}
                </p>
              ))}
            </div>
          )}

          {/* Highlighted command */}
          {formatted.commandMd && (
            <div className="mt-1 border-l-[3px] border-primary pl-3.5 py-0.5">
              <div className="text-[16px] font-semibold leading-relaxed text-foreground">
                <MarkdownMath content={formatted.commandMd} className="prose-p:my-0" />
              </div>
            </div>
          )}
        </section>

        {/* Right column (45% -> 5/12): Alternatives & Post-Answer */}
        <section className="lg:col-span-5 h-full overflow-y-auto folio-scroll rounded-xl border border-border bg-card p-5 flex flex-col gap-3">
          {/* Alternatives A-E */}
          <div className="space-y-1.5">
            {current.alternatives_json.map((alt) => {
              const letter = alt.letter.toUpperCase() as "A" | "B" | "C" | "D" | "E";
              const colorTheme = OPTION_COLORS[letter] ?? OPTION_COLORS.A;
              const isSelected = selected === letter;
              const isCrossed = crossed.has(letter);
              const isCorrectOption =
                result && (result.isAnnulled || result.correctOption === letter);
              const isWrongSelected =
                result && isSelected && !result.isCorrect && result.correctOption !== letter;

              return (
                <div
                  key={letter}
                  className={cn(
                    "group relative flex items-stretch gap-2 rounded-xl border transition-all",
                    !result && isSelected
                      ? colorTheme.rowSelected
                      : !result
                        ? "border-border bg-background/60 hover:border-foreground/30 hover:bg-muted/40"
                        : isCorrectOption
                          ? "border-emerald-500/60 bg-emerald-500/10"
                          : isWrongSelected
                            ? "border-destructive/60 bg-destructive/10"
                            : "border-border/60 bg-background/40 opacity-70",
                  )}
                >
                  <button
                    type="button"
                    disabled={Boolean(result)}
                    onClick={() => setSelected(letter)}
                    className={cn(
                      "flex-1 flex items-start gap-3 p-3 text-left cursor-pointer disabled:cursor-default",
                      isCrossed && !result && "opacity-40 line-through",
                    )}
                  >
                    <span
                      className={cn(
                        "shrink-0 w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center border transition-colors",
                        !result && isSelected
                          ? colorTheme.badgeSelected
                          : !result
                            ? colorTheme.badge
                            : isCorrectOption
                              ? "bg-emerald-500 text-white border-emerald-500"
                              : isWrongSelected
                                ? "bg-destructive text-white border-destructive"
                                : "bg-secondary text-secondary-foreground border-border",
                      )}
                    >
                      {letter}
                    </span>
                    <div className="flex-1 min-w-0 text-sm leading-snug pt-0.5">
                      {alt.text && <MarkdownMath content={alt.text} className="prose-p:my-0" />}
                      {alt.file && (
                        <QuestionImage
                          src={alt.file}
                          alt={`Alternativa ${letter}`}
                        />
                      )}
                    </div>
                  </button>

                  {!result && (
                    <button
                      type="button"
                      onClick={() => toggleCross(letter)}
                      title={isCrossed ? "Restaurar alternativa" : "Riscar distrator"}
                      className={cn(
                        "px-2.5 flex items-center justify-center border-l border-border/50 text-muted-foreground hover:text-foreground transition-opacity cursor-pointer",
                        isCrossed ? "opacity-100 text-primary" : "opacity-0 group-hover:opacity-100",
                      )}
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pre-answer: 1-click confidence & confirm */}
          {!result ? (
            <div className="pt-2.5 border-t border-border/70 space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                  <span>CONFIANÇA</span>
                  <span>Atalhos: A–E · 1–3 · Enter</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {CONFIDENCE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setConfidence(opt.id)}
                      className={cn(
                        "h-8 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5",
                        confidence === opt.id
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="font-mono text-[10px] opacity-65">{opt.key}</span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <Button
                type="button"
                size="lg"
                disabled={!selected || submitting}
                onClick={handleConfirm}
                className="w-full"
              >
                {submitting ? "Registrando..." : "Confirmar Resposta (Enter)"}
              </Button>
            </div>
          ) : (
            /* Post-answer animated feedback + 3 mini-tabs */
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="space-y-4 pt-2 border-t border-border"
            >
              {/* Result Banner */}
              <div
                className={cn(
                  "rounded-xl border p-3.5 flex items-center justify-between gap-3",
                  result.isCorrect
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-destructive/40 bg-destructive/10 text-destructive",
                )}
              >
                <div className="flex items-center gap-2.5">
                  {result.isCorrect ? (
                    <Check className="w-5 h-5 shrink-0" />
                  ) : (
                    <X className="w-5 h-5 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-semibold">
                      {result.isAnnulled
                        ? "Questão anulada pelo INEP"
                        : result.isCorrect
                          ? "Resposta correta!"
                          : `Incorreta · Gabarito: ${result.correctOption}`}
                    </p>
                    {(!result.isCorrect || confidence !== "certeza") && (
                      <p className="text-[11px] opacity-80">
                        Adicionada automaticamente à Revisão Espaçada.
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onNext}
                  className="shrink-0 bg-background/80"
                >
                  Próxima →
                </Button>
              </div>

              {/* 1-click error reason */}
              {(!result.isCorrect || confidence !== "certeza") && (
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Por que errou ou ficou em dúvida?
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ERROR_REASONS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleSelectErrorReason(r.id)}
                        className={cn(
                          "h-7 px-2.5 rounded-lg border text-xs transition-colors cursor-pointer",
                          errorReason === r.id
                            ? "border-primary bg-primary/15 text-foreground font-medium"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3 clean mini-tabs */}
              <div className="space-y-3">
                <div className="flex items-center gap-1 rounded-lg bg-muted/70 p-1">
                  <button
                    type="button"
                    onClick={() => setPostTab("apoio")}
                    className={cn(
                      "flex-1 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5",
                      postTab === "apoio"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <FunctionSquare className="w-3.5 h-3.5" />
                    <span>Apoio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostTab("nota")}
                    className={cn(
                      "flex-1 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5",
                      postTab === "nota"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Minha Nota</span>
                  </button>
                  {showAiTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setPostTab("ia");
                        if (!explanation && !aiLoading) {
                          void handleExplain();
                        }
                      }}
                      className={cn(
                        "flex-1 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5",
                        postTab === "ia"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Explicação IA</span>
                    </button>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  {postTab === "apoio" && (
                    <motion.div
                      key="apoio"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-3"
                    >
                      {supportLoading ? (
                        <p className="text-xs text-muted-foreground">
                          Buscando fórmulas e flashcards de {current.topic}...
                        </p>
                      ) : supportFormulas.length === 0 && supportFlashcards.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Sem fórmulas ou flashcards catalogados para este tópico ainda.
                        </p>
                      ) : (
                        <>
                          {supportFormulas.map((f) => (
                            <div
                              key={f.id}
                              className="rounded-xl border border-border bg-background/70 p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-foreground">
                                  {f.title}
                                </span>
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {f.topic}
                                </span>
                              </div>
                              <div className="rounded-lg bg-secondary/50 px-2 py-1">
                                <InlineKatex latex={f.latex} />
                              </div>
                              {f.when_to_use && (
                                <p className="text-xs text-muted-foreground">
                                  {f.when_to_use}
                                </p>
                              )}
                            </div>
                          ))}

                          {supportFlashcards.map((card) => {
                            const flipped = flippedCards.has(card.id);
                            const queued =
                              queuedFlashcards.has(card.id) ||
                              workspaceData.practice.queuedFlashcardIds.includes(card.id);
                            return (
                              <div
                                key={card.id}
                                className="rounded-xl border border-border bg-background/70 p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] uppercase text-muted-foreground inline-flex items-center gap-1">
                                    <Layers className="w-3 h-3" />
                                    Flashcard · {card.topic}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFlippedCards((prev) => {
                                          const n = new Set(prev);
                                          if (n.has(card.id)) n.delete(card.id);
                                          else n.add(card.id);
                                          return n;
                                        })
                                      }
                                      className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCw className="w-3 h-3" />
                                      {flipped ? "Frente" : "Virar"}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={queued}
                                      onClick={async () => {
                                        const res = await addFlashcardToQueue(card.id);
                                        setQueuedFlashcards((prev) => new Set(prev).add(card.id));
                                        if (res?.item) {
                                          addReviewItemsLocal([res.item], [card.id]);
                                        }
                                      }}
                                      className="ml-2 text-[11px] text-muted-foreground hover:text-foreground disabled:text-[#00B517] cursor-pointer"
                                    >
                                      {queued ? "Na fila ✓" : "+ Revisão"}
                                    </button>
                                  </div>
                                </div>
                                <div className="text-xs">
                                  <MarkdownMath
                                    content={flipped ? card.back_md : card.front_md}
                                    className="prose-p:my-0"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </>
                      )}
                    </motion.div>
                  )}

                  {postTab === "nota" && (
                    <motion.div
                      key="nota"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-3"
                    >
                      <Textarea
                        value={feynman}
                        onChange={(e) => {
                          setFeynman(e.target.value);
                          setFeynmanSaved(false);
                        }}
                        rows={4}
                        placeholder="Explique com suas palavras por que a correta está certa e onde morava a pegadinha..."
                        className="text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={feynmanSaving || !feynman.trim()}
                          onClick={handleSaveFeynman}
                        >
                          {feynmanSaved ? "Nota salva ✓" : feynmanSaving ? "Salvando..." : "Salvar Nota"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={openFlashcardModal}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Criar Flashcard
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  {postTab === "ia" && showAiTab && (
                    <motion.div
                      key="ia"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-3"
                    >
                      {aiLoading && (
                        <p className="text-xs text-muted-foreground">
                          Carregando explicação detalhada...
                        </p>
                      )}
                      {aiError && (
                        <p className="text-xs text-destructive">{aiError}</p>
                      )}
                      {explanation && (
                        <div className="space-y-2.5 text-xs">
                          <div className="rounded-xl border border-border bg-background/70 p-3 space-y-1">
                            <p className="font-mono text-[10px] uppercase text-primary">
                              Leitura estratégica
                            </p>
                            <MarkdownMath content={explanation.data.leitura_estrategica} />
                          </div>
                          <div className="rounded-xl border border-border bg-background/70 p-3 space-y-1">
                            <p className="font-mono text-[10px] uppercase text-primary">
                              Resolução passo a passo
                            </p>
                            <MarkdownMath content={explanation.data.resolucao_passo_a_passo} />
                          </div>
                          <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-1">
                            <p className="font-mono text-[10px] uppercase text-primary">
                              Pílula de teoria
                            </p>
                            <MarkdownMath content={explanation.data.pilula_teoria} />
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </section>
      </div>

      {/* Create Flashcard Modal */}
      <Dialog open={fcOpen} onOpenChange={setFcOpen}>
        <DialogContent className="sm:max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="font-heading text-base">
              Criar Flashcard da Questão
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <label className="font-mono text-[11px] uppercase text-muted-foreground">
                Frente (Pergunta)
              </label>
              <Input
                value={fcFront}
                onChange={(e) => setFcFront(e.target.value)}
                className="text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="font-mono text-[11px] uppercase text-muted-foreground">
                Verso (Resposta / Síntese)
              </label>
              <Textarea
                value={fcBack}
                onChange={(e) => setFcBack(e.target.value)}
                rows={4}
                className="text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setFcOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={fcSaving || !fcFront.trim() || !fcBack.trim()}
                onClick={handleCreateFlashcard}
              >
                {fcSaved ? "Salvo na fila ✓" : fcSaving ? "Salvando..." : "Salvar Flashcard"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StudyWorkspace({
  questions: initialQuestions,
  availableTopics,
  answeredIds,
  wrongIds,
  guessedIds,
  favoriteIds,
  cachedExplanationIds: initialCachedIds,
  aiEnabled,
}: StudyWorkspaceProps) {
  const { data, recordAnswerLocal } = useWorkspace();
  const preferredLang = data.profile.preferred_language;

  const [filters, setFilters] = useState<StudyFilters>({
    area: "",
    year: "",
    topic: "",
    mode: "random",
    status: "all",
    onlyPreferredLang: false,
  });

  const [questions, setQuestions] = useState<StudyQuestion[]>(initialQuestions);
  const [cachedIds, setCachedIds] = useState<string[]>(initialCachedIds);
  const [index, setIndex] = useState(0);
  const [loadingBatch, setLoadingBatch] = useState(false);

  const seenSessionIdsRef = useRef<Set<string>>(new Set());
  const hasMountedRandomRef = useRef(false);

  const fetchRandomBatch = useCallback(
    async (
      activeFilters: StudyFilters,
      options: { append?: boolean } = {},
    ) => {
      setLoadingBatch(true);
      try {
        const excludeIds = Array.from(seenSessionIdsRef.current).slice(-450);
        const res = await fetch("/api/questions/random", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            area: activeFilters.area || null,
            year: activeFilters.year ? Number(activeFilters.year) : null,
            topic: activeFilters.topic || null,
            status: activeFilters.status,
            language: activeFilters.onlyPreferredLang ? preferredLang : null,
            limit: 30,
            excludeIds,
          }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          questions: StudyQuestion[];
          cachedExplanationIds: string[];
        };

        const incoming = (json.questions ?? []).filter(
          (q) =>
            formatQuestion({
              context_md: q.context_md,
              statement_md: q.statement_md,
            }).hasContent,
        );
        for (const q of incoming) {
          seenSessionIdsRef.current.add(q.id);
        }

        if (options.append) {
          setQuestions((prev) => {
            const existing = new Set(prev.map((p) => p.id));
            const unique = incoming.filter((q) => !existing.has(q.id));
            return [...prev, ...unique];
          });
          setCachedIds((prev) =>
            Array.from(new Set([...prev, ...(json.cachedExplanationIds ?? [])])),
          );
        } else {
          setQuestions(incoming);
          setCachedIds(json.cachedExplanationIds ?? []);
          setIndex(0);
        }
      } finally {
        setLoadingBatch(false);
      }
    },
    [preferredLang],
  );

  // Real default: Aleatório Global via POST /api/questions/random on initial mount
  useEffect(() => {
    if (hasMountedRandomRef.current) return;
    hasMountedRandomRef.current = true;
    void fetchRandomBatch(filters, { append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateFilters = (patch: Partial<StudyFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    setIndex(0);
    if (next.mode === "random") {
      void fetchRandomBatch(next, { append: false });
    } else {
      // For recent / incidence, fetch a fresh batch if area/year/topic/status/lang changed, or sort existing
      void fetchRandomBatch(next, { append: false });
    }
  };

  const cachedSet = useMemo(() => new Set(cachedIds), [cachedIds]);
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const displayedList = useMemo(() => {
    const ansSet = new Set(answeredIds);
    const errSet = new Set(wrongIds);
    const guessSet = new Set(guessedIds);

    const base = questions.filter((item) => {
      if (
        !formatQuestion({
          context_md: item.context_md,
          statement_md: item.statement_md,
        }).hasContent
      ) {
        return false;
      }
      if (filters.area && item.area !== filters.area) return false;
      if (filters.year && String(item.exam_year) !== filters.year) return false;
      if (filters.topic && item.topic !== filters.topic) return false;
      if (filters.onlyPreferredLang && item.language && item.language !== preferredLang) {
        return false;
      }
      if (filters.status === "unanswered" && ansSet.has(item.id)) return false;
      if (filters.status === "wrong" && !errSet.has(item.id)) return false;
      if (filters.status === "guessed" && !guessSet.has(item.id)) return false;
      if (filters.status === "favorite" && !favoriteSet.has(item.id)) return false;
      return true;
    });

    if (filters.mode === "recent") {
      return [...base].sort(
        (a, b) => b.exam_year - a.exam_year || a.number - b.number,
      );
    }
    if (filters.mode === "incidence") {
      return [...base].sort((a, b) => b.incidence_weight - a.incidence_weight);
    }
    return base;
  }, [
    questions,
    filters,
    preferredLang,
    answeredIds,
    wrongIds,
    guessedIds,
    favoriteSet,
  ]);

  const safeIndex = Math.min(index, Math.max(0, displayedList.length - 1));
  const current = displayedList[safeIndex] ?? null;

  const handleNext = useCallback(() => {
    setIndex((prev) => {
      const nextIdx = Math.min(displayedList.length - 1, prev + 1);
      if (
        filters.mode === "random" &&
        displayedList.length - nextIdx <= 3 &&
        !loadingBatch
      ) {
        void fetchRandomBatch(filters, { append: true });
      }
      return nextIdx;
    });
  }, [displayedList.length, fetchRandomBatch, filters, loadingBatch]);

  return (
    <div className="h-full flex flex-col gap-3 p-4 sm:p-5 overflow-hidden">
      {/* Ultra-compact 1-line filter bar */}
      <div className="shrink-0 flex flex-wrap lg:flex-nowrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
        <select
          aria-label="Área"
          value={filters.area}
          onChange={(e) => updateFilters({ area: e.target.value, topic: "" })}
          className="h-8 rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">Todas Áreas</option>
          <option value="LC">LC · Linguagens</option>
          <option value="CH">CH · Humanas</option>
          <option value="CN">CN · Natureza</option>
          <option value="MT">MT · Matemática</option>
        </select>

        <select
          aria-label="Ano"
          value={filters.year}
          onChange={(e) => updateFilters({ year: e.target.value })}
          className="h-8 rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">2009–2026</option>
          {Array.from({ length: 18 }, (_, i) => 2026 - i).map((y) => (
            <option key={y} value={String(y)}>
              ENEM {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Assunto"
          value={filters.topic}
          onChange={(e) => updateFilters({ topic: e.target.value })}
          className="h-8 max-w-[190px] rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">Todos Assuntos</option>
          {availableTopics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          aria-label="Modo"
          value={filters.mode}
          onChange={(e) =>
            updateFilters({ mode: e.target.value as StudyFilters["mode"] })
          }
          className="h-8 rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="random">Aleatório Global</option>
          <option value="recent">Mais Recentes</option>
          <option value="incidence">Incidência</option>
        </select>

        <select
          aria-label="Status"
          value={filters.status}
          onChange={(e) =>
            updateFilters({ status: e.target.value as StudyFilters["status"] })
          }
          className="h-8 rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="all">Todas</option>
          <option value="unanswered">Não feitas</option>
          <option value="wrong">Erradas</option>
          <option value="guessed">Chutadas</option>
          <option value="favorite">Favoritas</option>
        </select>

        <button
          type="button"
          onClick={() =>
            updateFilters({ onlyPreferredLang: !filters.onlyPreferredLang })
          }
          className={cn(
            "h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
            filters.onlyPreferredLang
              ? "border-primary bg-primary/15 text-primary"
              : "border-border bg-background text-muted-foreground hover:text-foreground",
          )}
          title={`Filtrar língua estrangeira do perfil (${preferredLang})`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span className="capitalize">{preferredLang}</span>
        </button>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={loadingBatch}
          onClick={() => void fetchRandomBatch(filters, { append: false })}
          className="ml-auto shrink-0"
        >
          <Dices className="w-3.5 h-3.5" />
          <span>{loadingBatch ? "Sorteando..." : "Sortear"}</span>
        </Button>
      </div>

      {/* Main 55% / 45% Split */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {!current ? (
          <div className="h-full rounded-xl border border-border bg-card flex flex-col items-center justify-center p-8 text-center gap-3">
            <p className="text-sm text-muted-foreground">
              {loadingBatch
                ? "Sorteando questões do banco 2009–2026..."
                : "Nenhuma questão encontrada com os filtros atuais."}
            </p>
            {!loadingBatch && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateFilters({
                    area: "",
                    year: "",
                    topic: "",
                    mode: "random",
                    status: "all",
                    onlyPreferredLang: false,
                  })
                }
              >
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <QuestionStudyPanel
            key={current.id}
            current={current}
            index={safeIndex}
            totalCount={displayedList.length}
            initialFavorite={favoriteSet.has(current.id)}
            hasCachedAi={cachedSet.has(current.id)}
            aiEnabled={aiEnabled}
            onPrev={() => setIndex((i) => Math.max(0, i - 1))}
            onNext={handleNext}
            onAnswered={({ question, isCorrect, confidence, isFavorite }) => {
              recordAnswerLocal({
                question_id: question.id,
                is_correct: isCorrect,
                confidence_level: confidence,
                is_favorite: isFavorite,
                answered_at: new Date().toISOString(),
                area: question.area,
                discipline: question.discipline,
                topic: question.topic,
                incidence_weight: question.incidence_weight,
              });
            }}
          />
        )}
      </div>
    </div>
  );
}
