"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Repeat,
  RotateCw,
} from "lucide-react";
import {
  addDeckBatchToQueue,
  addFlashcardToQueue,
  getFlashcardsByDiscipline,
  rateReviewItem,
} from "@/app/actions/review";
import { useWorkspace } from "@/lib/store/workspace-store";
import { MarkdownMath } from "@/components/shared/MarkdownMath";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ReviewItem {
  id: string;
  interval_days: number;
  repetitions: number;
  feynman_note?: string | null;
  error_reason?: string | null;
  question?: {
    id: string;
    number: number;
    area: string;
    discipline: string;
    topic: string;
    context_md: string;
    statement_md: string;
    correct_option: string | null;
  } | null;
  flashcard?: {
    id: string;
    area: string;
    discipline: string;
    topic: string;
    front_md: string;
    back_md: string;
  } | null;
}

export interface ErrorEntry {
  id: string;
  question_id: string;
  selected_option: string;
  confidence_level: string;
  error_reason: string | null;
  feynman_note: string | null;
  answered_at: string;
  question?: {
    number: number;
    area: string;
    discipline: string;
    topic: string;
    statement_md: string;
    correct_option: string | null;
  } | null;
}

export interface GlobalFlashcard {
  id: string;
  area: string;
  discipline: string;
  topic: string;
  front_md: string;
  back_md?: string;
}

const REASON_LABELS: Record<string, string> = {
  base_teorica: "Base teórica",
  interpretacao: "Interpretação",
  distrator_pegadinha: "Distrator / Pegadinha",
  atencao_calculo: "Atenção / Cálculo",
  tempo: "Tempo",
};

const RATING_BUTTONS = [
  {
    id: "again" as const,
    key: "1",
    label: "Errei",
    sub: "1 dia",
    tone: "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20",
  },
  {
    id: "hard" as const,
    key: "2",
    label: "Difícil",
    sub: "curto",
    tone: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20",
  },
  {
    id: "good" as const,
    key: "3",
    label: "Bom",
    sub: "normal",
    tone: "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20",
  },
  {
    id: "easy" as const,
    key: "4",
    label: "Fácil",
    sub: "longo",
    tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20",
  },
];

type ReviewView = "fila" | "erros" | "decks";

export function ReviewWorkspace({
  dueItems: initialDue,
  errorEntries,
  sampleFlashcards,
}: {
  dueItems: ReviewItem[];
  errorEntries: ErrorEntry[];
  sampleFlashcards: GlobalFlashcard[];
}) {
  const {
    data: workspaceData,
    navigate,
    removeReviewItemLocal,
    addReviewItemsLocal,
  } = useWorkspace();

  const [view, setView] = useState<ReviewView>("fila");
  const [queue, setQueue] = useState<ReviewItem[]>(initialDue);
  const [totalSessionCount, setTotalSessionCount] = useState<number>(initialDue.length);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [ratingLoading, setRatingLoading] = useState(false);

  // Error notebook filter
  const [reasonFilter, setReasonFilter] = useState("");

  // Decks by discipline (from get_flashcard_decks_summary RPC, fallback to sampleFlashcards)
  const deckSummaries = useMemo(() => {
    const rpcDecks = workspaceData.practice.flashcardDecks ?? [];
    if (rpcDecks.length > 0) {
      return [...rpcDecks].sort((a, b) =>
        a.discipline.localeCompare(b.discipline, "pt-BR"),
      );
    }
    const map = new Map<string, { area: string; count: number }>();
    for (const card of sampleFlashcards) {
      const disc = card.discipline || "Geral";
      const prev = map.get(disc);
      map.set(disc, { area: card.area, count: (prev?.count ?? 0) + 1 });
    }
    return Array.from(map.entries())
      .map(([discipline, info]) => ({
        discipline,
        area: info.area,
        total_cards: info.count,
        topics_count: 0,
      }))
      .sort((a, b) => a.discipline.localeCompare(b.discipline, "pt-BR"));
  }, [workspaceData.practice.flashcardDecks, sampleFlashcards]);

  const [selectedDeck, setSelectedDeck] = useState<string>(
    deckSummaries[0]?.discipline ?? "",
  );
  const activeDeck = selectedDeck || deckSummaries[0]?.discipline || "";
  const [deckPage, setDeckPage] = useState(0);
  const [deckCards, setDeckCards] = useState<GlobalFlashcard[]>([]);
  const [deckTotal, setDeckTotal] = useState(0);
  const [loadedDeckKey, setLoadedDeckKey] = useState<string>("");
  const [addingCardId, setAddingCardId] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(
    () => new Set(workspaceData.practice.queuedFlashcardIds ?? []),
  );

  const queuedSet = useMemo(() => {
    const s = new Set(workspaceData.practice.queuedFlashcardIds ?? []);
    for (const id of addedIds) s.add(id);
    return s;
  }, [workspaceData.practice.queuedFlashcardIds, addedIds]);

  const DECK_PAGE_SIZE = 9;
  const currentDeckKey = `${activeDeck}:${deckPage}`;
  const deckLoading = view === "decks" && Boolean(activeDeck) && loadedDeckKey !== currentDeckKey;

  useEffect(() => {
    if (view !== "decks" || !activeDeck) return;
    let cancelled = false;
    const reqKey = `${activeDeck}:${deckPage}`;
    getFlashcardsByDiscipline(activeDeck, deckPage, DECK_PAGE_SIZE)
      .then((res) => {
        if (cancelled) return;
        setDeckCards(res.cards);
        setDeckTotal(res.total);
        setLoadedDeckKey(reqKey);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = sampleFlashcards.filter(
          (c) => (c.discipline || "Geral") === activeDeck,
        );
        setDeckCards(
          fallback.slice(
            deckPage * DECK_PAGE_SIZE,
            deckPage * DECK_PAGE_SIZE + DECK_PAGE_SIZE,
          ),
        );
        setDeckTotal(fallback.length);
        setLoadedDeckKey(reqKey);
      });
    return () => {
      cancelled = true;
    };
  }, [view, activeDeck, deckPage, sampleFlashcards]);

  const prependToLocalQueue = useCallback((items: ReviewItem[]) => {
    if (items.length === 0) return;
    setQueue((prev) => {
      const existingIds = new Set(prev.map((i) => i.id));
      const fresh = items.filter((i) => !existingIds.has(i.id));
      if (fresh.length === 0) return prev;
      setTotalSessionCount((t) => t + fresh.length);
      return [...fresh, ...prev];
    });
  }, []);

  const handleAddSingleCard = useCallback(
    async (cardId: string) => {
      if (addingCardId) return;
      setAddingCardId(cardId);
      try {
        const res = await addFlashcardToQueue(cardId);
        setAddedIds((prev) => new Set(prev).add(cardId));
        if (res?.item) {
          addReviewItemsLocal([res.item], [cardId]);
          prependToLocalQueue([res.item]);
        }
      } finally {
        setAddingCardId(null);
      }
    },
    [addingCardId, addReviewItemsLocal, prependToLocalQueue],
  );

  const handleAddDeckBatch = useCallback(async () => {
    if (!activeDeck || batchLoading) return;
    setBatchLoading(true);
    setBatchFeedback(null);
    try {
      const res = await addDeckBatchToQueue(activeDeck, 10);
      setAddedIds((prev) => {
        const next = new Set(prev);
        for (const id of res.flashcardIds) next.add(id);
        return next;
      });
      if (res.items.length > 0) {
        addReviewItemsLocal(res.items, res.flashcardIds);
        prependToLocalQueue(res.items);
      }
      setBatchFeedback(`${res.addedCount} cards na fila ✓`);
    } finally {
      setBatchLoading(false);
    }
  }, [activeDeck, batchLoading, addReviewItemsLocal, prependToLocalQueue]);

  const current = queue[0] ?? null;

  const handleRate = useCallback(
    async (rating: "again" | "hard" | "good" | "easy") => {
      if (!current || ratingLoading) return;
      setRatingLoading(true);
      try {
        await rateReviewItem({ reviewId: current.id, rating });
        removeReviewItemLocal(current.id);
        setQueue((prev) => prev.slice(1));
        setReviewedCount((c) => c + 1);
        setRevealed(false);
      } finally {
        setRatingLoading(false);
      }
    },
    [current, ratingLoading, removeReviewItemLocal],
  );

  // Keyboard shortcuts for Fila do Dia: Space to flip, 1-4 to rate
  useEffect(() => {
    if (view !== "fila" || !current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setRevealed((r) => !r);
        return;
      }
      if (!revealed) return;
      if (e.key === "1") {
        e.preventDefault();
        void handleRate("again");
      } else if (e.key === "2") {
        e.preventDefault();
        void handleRate("hard");
      } else if (e.key === "3") {
        e.preventDefault();
        void handleRate("good");
      } else if (e.key === "4") {
        e.preventDefault();
        void handleRate("easy");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, current, revealed, handleRate]);

  const filteredErrors = useMemo(
    () =>
      errorEntries.filter((e) =>
        reasonFilter ? e.error_reason === reasonFilter : true,
      ),
    [errorEntries, reasonFilter],
  );

  const activeDeckSummary = useMemo(
    () => deckSummaries.find((d) => d.discipline === activeDeck) ?? null,
    [deckSummaries, activeDeck],
  );
  const effectiveDeckTotal = deckTotal || activeDeckSummary?.total_cards || 0;
  const deckTotalPages = Math.max(1, Math.ceil(effectiveDeckTotal / DECK_PAGE_SIZE));
  const safeDeckPage = Math.min(deckPage, deckTotalPages - 1);

  const progressPct =
    totalSessionCount > 0
      ? Math.min(100, Math.round((reviewedCount / totalSessionCount) * 100))
      : 100;

  return (
    <div className="h-full flex flex-col gap-4 p-4 sm:p-6 max-w-6xl mx-auto overflow-hidden">
      {/* Top View Switcher */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-muted/70 p-1">
          {(
            [
              { id: "fila", label: `Fila do Dia (${queue.length})` },
              { id: "erros", label: `Caderno de Erros (${errorEntries.length})` },
              { id: "decks", label: "Decks por Disciplina" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={cn(
                "h-8 px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                view === tab.id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {view === "fila" && totalSessionCount > 0 && (
          <div className="flex items-center gap-3 min-w-[200px]">
            <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono text-xs text-muted-foreground shrink-0">
              {reviewedCount}/{totalSessionCount}
            </span>
          </div>
        )}
      </div>

      {/* View 1: Fila do Dia */}
      {view === "fila" && (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden">
          {!current ? (
            <div className="w-full max-w-lg rounded-xl border border-border bg-card p-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <Repeat className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-xl font-semibold text-foreground">
                  {reviewedCount > 0
                    ? "Fila de hoje concluída!"
                    : "Nenhum item pendente para hoje"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Questões erradas, dúvidas e flashcards criados aparecem aqui no
                  intervalo ideal de retenção.
                </p>
              </div>
              <Button
                type="button"
                size="md"
                onClick={() => navigate("practice", "questions")}
              >
                Praticar novas questões
              </Button>
            </div>
          ) : (
            <div className="w-full max-w-3xl h-full flex flex-col gap-4 min-h-0">
              {/* 3D Flip Card */}
              <div
                className="flex-1 min-h-0 relative cursor-pointer"
                style={{ perspective: "1200px" }}
                onClick={() => setRevealed((r) => !r)}
              >
                <motion.div
                  className="w-full h-full relative"
                  animate={{ rotateY: revealed ? 180 : 0 }}
                  transition={{ duration: 0.4, type: "spring", stiffness: 220, damping: 24 }}
                  style={{ transformStyle: "preserve-3d" }}
                >
                  {/* Front face */}
                  <div
                    className="absolute inset-0 rounded-xl border border-border bg-card p-6 flex flex-col overflow-hidden"
                    style={{ backfaceVisibility: "hidden" }}
                  >
                    <div className="shrink-0 flex items-center justify-between gap-2 pb-3 border-b border-border/70 text-xs font-mono text-muted-foreground">
                      <span>
                        {current.flashcard
                          ? `Flashcard · ${current.flashcard.discipline} · ${current.flashcard.topic}`
                          : `Questão ${current.question?.number} · ${current.question?.discipline} · ${current.question?.topic}`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-primary">
                        <RotateCw className="w-3 h-3" />
                        Espaço para virar
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto folio-scroll py-4 space-y-4">
                      {current.flashcard ? (
                        <div className="text-base leading-relaxed">
                          <MarkdownMath content={current.flashcard.front_md} />
                        </div>
                      ) : current.question ? (
                        <>
                          {current.question.context_md && (
                            <div className="text-sm text-foreground/90 leading-relaxed">
                              <MarkdownMath content={current.question.context_md} />
                            </div>
                          )}
                          <div className="text-base font-medium text-foreground">
                            <MarkdownMath content={current.question.statement_md} />
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Back face */}
                  <div
                    className="absolute inset-0 rounded-xl border border-primary/40 bg-card p-6 flex flex-col overflow-hidden"
                    style={{
                      backfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                    }}
                  >
                    <div className="shrink-0 flex items-center justify-between gap-2 pb-3 border-b border-border/70 text-xs font-mono">
                      <span className="text-primary font-semibold uppercase tracking-wider">
                        Resposta
                      </span>
                      <span className="text-muted-foreground">
                        Repetições: {current.repetitions}
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto folio-scroll py-4 space-y-4">
                      {current.flashcard ? (
                        <div className="text-base leading-relaxed">
                          <MarkdownMath content={current.flashcard.back_md} />
                        </div>
                      ) : current.question ? (
                        <div className="space-y-4">
                          <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 flex items-center justify-between">
                            <span className="text-sm font-medium text-foreground">
                              Gabarito oficial
                            </span>
                            <span className="font-mono text-lg font-bold text-primary">
                              {current.question.correct_option ?? "-"}
                            </span>
                          </div>

                          {current.feynman_note && (
                            <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-1.5">
                              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-primary font-semibold">
                                <BookMarked className="w-3.5 h-3.5" />
                                Sua Nota Feynman
                              </div>
                              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                                {current.feynman_note}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Action Controls */}
              <div className="shrink-0">
                {!revealed ? (
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => setRevealed(true)}
                    className="w-full"
                  >
                    Mostrar resposta (Espaço)
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {RATING_BUTTONS.map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        disabled={ratingLoading}
                        onClick={() => void handleRate(btn.id)}
                        className={cn(
                          "h-14 rounded-xl border px-3 flex flex-col items-center justify-center transition-colors cursor-pointer disabled:opacity-50",
                          btn.tone,
                        )}
                      >
                        <span className="text-sm font-semibold">
                          {btn.key} · {btn.label}
                        </span>
                        <span className="font-mono text-[10px] opacity-80">
                          {btn.sub}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* View 2: Caderno de Erros */}
      {view === "erros" && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div className="shrink-0 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setReasonFilter("")}
              className={cn(
                "h-8 px-3 rounded-lg text-xs border transition-colors cursor-pointer",
                reasonFilter === ""
                  ? "border-primary bg-primary/15 text-foreground font-medium"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              Todos
            </button>
            {Object.entries(REASON_LABELS).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setReasonFilter(k)}
                className={cn(
                  "h-8 px-3 rounded-lg text-xs border transition-colors cursor-pointer",
                  reasonFilter === k
                    ? "border-primary bg-primary/15 text-foreground font-medium"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto folio-scroll pr-1 space-y-2.5">
            {filteredErrors.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
                Nenhum erro registrado com este filtro.
              </div>
            ) : (
              filteredErrors.map((err) => (
                <div
                  key={err.id}
                  className="rounded-xl border border-border bg-card p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-foreground font-semibold">
                      Q{err.question?.number ?? "-"} · {err.question?.discipline} ·{" "}
                      {err.question?.topic}
                    </span>
                    <div className="flex items-center gap-2">
                      {err.error_reason && (
                        <span className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground">
                          {REASON_LABELS[err.error_reason] ?? err.error_reason}
                        </span>
                      )}
                      <span className="text-destructive">
                        Marcou {err.selected_option} · Gabarito{" "}
                        {err.question?.correct_option ?? "-"}
                      </span>
                    </div>
                  </div>
                  {err.question?.statement_md && (
                    <div className="text-xs text-muted-foreground line-clamp-2">
                      <MarkdownMath
                        content={err.question.statement_md}
                        className="prose-p:my-0"
                      />
                    </div>
                  )}
                  {err.feynman_note && (
                    <p className="text-xs text-foreground bg-secondary/50 rounded-lg px-3 py-2">
                      {err.feynman_note}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* View 3: Decks por Disciplina */}
      {view === "decks" && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {deckSummaries.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              Nenhum flashcard disponível no momento.
            </div>
          ) : (
            <>
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {deckSummaries.map((deck) => (
                    <button
                      key={deck.discipline}
                      type="button"
                      onClick={() => {
                        setSelectedDeck(deck.discipline);
                        setDeckPage(0);
                        setBatchFeedback(null);
                      }}
                      className={cn(
                        "h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                        activeDeck === deck.discipline
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border/70 bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{deck.discipline}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {deck.total_cards}
                      </span>
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!activeDeck || batchLoading || effectiveDeckTotal === 0}
                  onClick={() => void handleAddDeckBatch()}
                  className={cn(
                    "shrink-0 h-8 text-xs",
                    batchFeedback &&
                      "border border-[#00B517]/40 bg-[#00B517]/10 text-[#00B517]",
                  )}
                >
                  {batchFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{batchFeedback}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {batchLoading
                          ? "Adicionando..."
                          : "Adicionar deck à fila (10 cards)"}
                      </span>
                    </>
                  )}
                </Button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto folio-scroll pr-1">
                {deckLoading && deckCards.length === 0 ? (
                  <div className="rounded-xl border border-border/70 bg-card p-8 text-center text-sm text-muted-foreground">
                    Carregando flashcards de {activeDeck}...
                  </div>
                ) : deckCards.length === 0 ? (
                  <div className="rounded-xl border border-border/70 bg-card p-8 text-center text-sm text-muted-foreground">
                    Nenhum flashcard encontrado em {activeDeck}.
                  </div>
                ) : (
                  <div
                    className={cn(
                      "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 items-start transition-opacity",
                      deckLoading && "opacity-60",
                    )}
                  >
                    {deckCards.map((card) => {
                      const isAdded = queuedSet.has(card.id);
                      const isAdding = addingCardId === card.id;
                      return (
                        <div
                          key={card.id}
                          className="rounded-xl border border-border/70 bg-card p-3.5 flex flex-col gap-2.5"
                        >
                          <div className="space-y-1">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground block truncate">
                              {card.topic}
                            </span>
                            <div className="text-sm text-foreground line-clamp-3 leading-snug">
                              <MarkdownMath
                                content={card.front_md}
                                className="prose-p:my-0"
                              />
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={isAdded ? "outline" : "outline"}
                            disabled={isAdded || isAdding}
                            onClick={() => void handleAddSingleCard(card.id)}
                            className={cn(
                              "w-full h-8 text-xs",
                              isAdded &&
                                "border-[#00B517]/40 bg-[#00B517]/10 text-[#00B517] opacity-100",
                            )}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Na fila ✓
                              </>
                            ) : isAdding ? (
                              "Adicionando..."
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                Adicionar à fila
                              </>
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="shrink-0 flex items-center justify-between pt-1">
                <span className="font-mono text-xs text-muted-foreground">
                  {effectiveDeckTotal} cards em {activeDeck} · Página{" "}
                  {safeDeckPage + 1} de {deckTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="outline"
                    disabled={safeDeckPage === 0 || deckLoading}
                    onClick={() => setDeckPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="outline"
                    disabled={safeDeckPage >= deckTotalPages - 1 || deckLoading}
                    onClick={() =>
                      setDeckPage((p) => Math.min(deckTotalPages - 1, p + 1))
                    }
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
