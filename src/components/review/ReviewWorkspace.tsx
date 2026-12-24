"use client";

import { useState } from "react";
import Link from "next/link";
import { BookMarked, Check, Plus, Repeat } from "lucide-react";
import { addFlashcardToQueue, rateReviewItem } from "@/app/actions/review";
import { MarkdownMath } from "@/components/shared/MarkdownMath";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
}

const REASON_LABELS: Record<string, string> = {
  base_teorica: "Base teórica",
  interpretacao: "Interpretação",
  distrator_pegadinha: "Distrator / Pegadinha",
  atencao_calculo: "Atenção / Cálculo",
  tempo: "Tempo",
};

export function ReviewWorkspace({
  dueItems: initialDue,
  errorEntries,
  sampleFlashcards,
}: {
  dueItems: ReviewItem[];
  errorEntries: ErrorEntry[];
  sampleFlashcards: GlobalFlashcard[];
}) {
  const [queue, setQueue] = useState<ReviewItem[]>(initialDue);
  const [revealed, setRevealed] = useState(false);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [reasonFilter, setReasonFilter] = useState("");
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const current = queue[0] ?? null;

  const handleRate = async (rating: "again" | "hard" | "good" | "easy") => {
    if (!current) return;
    setRatingLoading(true);
    try {
      await rateReviewItem({ reviewId: current.id, rating });
      setQueue((prev) => prev.slice(1));
      setRevealed(false);
    } finally {
      setRatingLoading(false);
    }
  };

  const filteredErrors = errorEntries.filter((e) =>
    reasonFilter ? e.error_reason === reasonFilter : true,
  );

  return (
    <Tabs defaultValue="fila" className="space-y-6">
      <TabsList className="flex-wrap h-auto">
        <TabsTrigger value="fila">
          Fila de Revisão ({queue.length})
        </TabsTrigger>
        <TabsTrigger value="erros">
          Caderno de Erros ({errorEntries.length})
        </TabsTrigger>
        <TabsTrigger value="decks">
          Explorar Flashcards
        </TabsTrigger>
      </TabsList>

      <TabsContent value="fila" className="space-y-4">
        {!current ? (
          <div className="border border-border rounded-lg p-10 bg-card text-center space-y-3">
            <Repeat className="w-6 h-6 text-primary mx-auto" />
            <h2 className="font-serif text-xl font-medium text-foreground">
              Nenhum item pendente para hoje
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Questões erradas, marcadas como dúvida ou flashcards adicionados
              aparecerão aqui automaticamente no intervalo ideal.
            </p>
            <Link href="/estudar" className={buttonVariants({ size: "sm" })}>
              Estudar novas questões
            </Link>
          </div>
        ) : (
          <div className="max-w-3xl border border-border rounded-lg p-6 bg-card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-xs font-mono text-muted-foreground">
              <span>
                {current.flashcard
                  ? `Flashcard · ${current.flashcard.discipline} · ${current.flashcard.topic}`
                  : `Questão ${current.question?.number} · ${current.question?.discipline} · ${current.question?.topic}`}
              </span>
              <div className="flex items-center gap-2">
                {current.error_reason && (
                  <span className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                    {REASON_LABELS[current.error_reason] ?? current.error_reason}
                  </span>
                )}
                <span>Repetições: {current.repetitions}</span>
              </div>
            </div>

            {current.flashcard ? (
              <div className="space-y-4 exam-reading-prose">
                <MarkdownMath content={current.flashcard.front_md} />
                {revealed && (
                  <div className="border-t border-border pt-4">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-primary mb-2">
                      Resposta
                    </p>
                    <MarkdownMath content={current.flashcard.back_md} />
                  </div>
                )}
              </div>
            ) : current.question ? (
              <div className="space-y-4 exam-reading-prose">
                <MarkdownMath content={current.question.context_md} />
                <div className="font-medium text-foreground">
                  <MarkdownMath content={current.question.statement_md} />
                </div>
                {revealed && (
                  <div className="border-t border-border pt-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-primary">
                        Gabarito oficial: {current.question.correct_option ?? "-"}
                      </span>
                      <Link
                        href={`/estudar?area=${encodeURIComponent(current.question.area)}&topic=${encodeURIComponent(current.question.topic)}`}
                        className="text-xs text-muted-foreground hover:text-foreground underline"
                      >
                        Abrir assunto no Estudo Livre
                      </Link>
                    </div>

                    {current.feynman_note && (
                      <div className="rounded-md border border-primary/35 bg-primary/10 p-4 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-primary font-semibold">
                          <BookMarked className="w-3.5 h-3.5" />
                          Sua Nota Feynman salva nesta questão
                        </div>
                        <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                          {current.feynman_note}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : null}

            <div className="border-t border-border pt-4">
              {!revealed ? (
                <Button type="button" onClick={() => setRevealed(true)} className="w-full">
                  Mostrar resposta
                </Button>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: "again", label: "Errei", sub: "1 dia" },
                      { id: "hard", label: "Difícil", sub: "curto" },
                      { id: "good", label: "Bom", sub: "normal" },
                      { id: "easy", label: "Fácil", sub: "longo" },
                    ] as const
                  ).map((btn) => (
                    <Button
                      key={btn.id}
                      type="button"
                      variant={btn.id === "again" ? "destructive" : "outline"}
                      disabled={ratingLoading}
                      onClick={() => handleRate(btn.id)}
                      className="flex flex-col h-auto py-2"
                    >
                      <span className="text-xs font-medium">{btn.label}</span>
                      <span className="text-[10px] opacity-80">{btn.sub}</span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </TabsContent>

      <TabsContent value="erros" className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setReasonFilter("")}
            className={cn(
              "px-3 py-1 rounded text-xs border transition-colors",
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
                "px-3 py-1 rounded text-xs border transition-colors",
                reasonFilter === k
                  ? "border-primary bg-primary/15 text-foreground font-medium"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filteredErrors.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6">
              Nenhum erro ou chute registrado neste filtro.
            </p>
          ) : (
            filteredErrors.map((e) => (
              <div
                key={e.id}
                className="border border-border rounded-lg p-4 bg-card space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-muted-foreground">
                    {e.question?.area} · {e.question?.discipline} · {e.question?.topic}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {e.error_reason && (
                      <span className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                        {REASON_LABELS[e.error_reason] ?? e.error_reason}
                      </span>
                    )}
                    <span className="text-destructive font-medium">
                      Marcou {e.selected_option} · Gabarito {e.question?.correct_option ?? "-"}
                    </span>
                  </div>
                </div>
                {e.question?.statement_md && (
                  <p className="text-sm text-foreground line-clamp-2">{e.question.statement_md}</p>
                )}
                {e.feynman_note && (
                  <div className="text-xs text-foreground/90 bg-secondary/60 border-l-2 border-primary px-3 py-2 rounded-r">
                    <strong className="text-primary font-mono uppercase text-[10px] tracking-wider block mb-0.5">
                      Nota Feynman
                    </strong>
                    <span className="whitespace-pre-line">{e.feynman_note}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </TabsContent>

      <TabsContent value="decks" className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Adicione flashcards do acervo global à sua fila pessoal de repetição espaçada.
        </p>
        <div className="grid md:grid-cols-2 gap-3">
          {sampleFlashcards.map((fc) => {
            const added = addedIds.has(fc.id);
            return (
              <div
                key={fc.id}
                className="border border-border rounded-lg p-4 bg-card flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <span className="font-mono text-[10px] uppercase text-muted-foreground">
                    {fc.area} · {fc.discipline} · {fc.topic}
                  </span>
                  <p className="text-sm text-foreground line-clamp-3">{fc.front_md}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={added ? "secondary" : "outline"}
                  disabled={added}
                  onClick={async () => {
                    await addFlashcardToQueue(fc.id);
                    setAddedIds((prev) => new Set(prev).add(fc.id));
                  }}
                >
                  {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </Button>
              </div>
            );
          })}
        </div>
      </TabsContent>
    </Tabs>
  );
}
