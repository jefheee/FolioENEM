"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  FunctionSquare,
  Layers,
  Plus,
  RotateCw,
  Scissors,
  Sparkles,
  TrendingUp,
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
import { AREA_LABELS } from "@/lib/pedagogy/taxonomy";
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

interface StudyWorkspaceProps {
  questions: StudyQuestion[];
  initialFilters: {
    area: string;
    year: string;
    app: string;
    topic: string;
    sort: string;
    status: string;
    q: string;
  };
  availableTopics: string[];
  answeredIds: string[];
  wrongIds: string[];
  guessedIds: string[];
  favoriteIds: string[];
  cachedExplanationIds: string[];
  aiEnabled: boolean;
}

function getIncidenceBadge(weight: number): { label: string; tone: string } {
  if (weight >= 1.4) {
    return {
      label: `Alta incidência (${weight.toFixed(1)}×)`,
      tone: "border-primary/50 bg-primary/15 text-primary",
    };
  }
  if (weight >= 1.0) {
    return {
      label: `Incidência relevante (${weight.toFixed(1)}×)`,
      tone: "border-border bg-secondary text-secondary-foreground",
    };
  }
  return {
    label: `Incidência padrão (${weight.toFixed(1)}×)`,
    tone: "border-border bg-background text-muted-foreground",
  };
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
}: QuestionStudyPanelProps) {
  // Per-question interaction state (auto-reset via React key={current.id})
  const [selected, setSelected] = useState<"A" | "B" | "C" | "D" | "E" | null>(null);
  const [crossed, setCrossed] = useState<Set<string>>(new Set());
  const [confidence, setConfidence] = useState<"certeza" | "duvida_chute" | "nao_sabia">("certeza");
  const [result, setResult] = useState<{
    answerId: string;
    isCorrect: boolean;
    correctOption: string | null;
    isAnnulled: boolean;
  } | null>(null);
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [isFav, setIsFav] = useState(initialFavorite);

  // Study support from local catalog (100% AI-free)
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportFormulas, setSupportFormulas] = useState<StudySupportFormula[]>([]);
  const [supportFlashcards, setSupportFlashcards] = useState<StudySupportFlashcard[]>([]);
  const [flippedCards, setFlippedCards] = useState<Set<string>>(new Set());
  const [queuedFlashcards, setQueuedFlashcards] = useState<Set<string>>(new Set());

  // AI Explanation (optional layer)
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<{
    data: ExplanationData;
    cached: boolean;
    modelVersion: string;
  } | null>(null);

  // Feynman (100% functional without AI)
  const [feynman, setFeynman] = useState("");
  const [feynmanSaving, setFeynmanSaving] = useState(false);
  const [feynmanSaved, setFeynmanSaved] = useState(false);
  const [feynmanNotice, setFeynmanNotice] = useState<string | null>(null);
  const [feynmanAi, setFeynmanAi] = useState<{
    clareza: string;
    precisao_conceitual: string;
    lacunas: string[];
    sugestao_melhoria: string;
  } | null>(null);
  const [feynmanLoading, setFeynmanLoading] = useState(false);

  // Flashcard creation modal
  const [fcOpen, setFcOpen] = useState(false);
  const [fcFront, setFcFront] = useState("");
  const [fcBack, setFcBack] = useState("");
  const [fcSaving, setFcSaving] = useState(false);
  const [fcSaved, setFcSaved] = useState(false);

  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const toggleCross = (letter: string) => {
    setCrossed((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const toggleFlipCard = (id: string) => {
    setFlippedCards((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!selected) return;
    const elapsed =
      startedAtRef.current > 0
        ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        : 1;

    const res = await submitAnswer({
      questionId: current.id,
      selectedOption: selected,
      confidenceLevel: confidence,
      timeSpentSeconds: elapsed,
    });
    setResult(res);

    // Carrega automaticamente apoio imediato do acervo (fórmulas + flashcards) 100% sem IA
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

  const handleExplain = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiNotice(null);
    try {
      const res = await fetch("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: current.id }),
      });
      const json = await res.json();
      if (json.aiAvailable === false) {
        setAiNotice(
          json.message ??
            "IA opcional não configurada neste ambiente. Use o apoio de fórmulas, flashcards e o Bloco Feynman normalmente.",
        );
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Falha ao gerar explicação.");
      setExplanation({
        data: json.explanation,
        cached: Boolean(json.cached),
        modelVersion: json.modelVersion,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Erro ao consultar Professor IA.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveFeynman = async () => {
    if (!result || !feynman.trim()) return;
    setFeynmanSaving(true);
    setFeynmanNotice(null);
    try {
      await saveFeynmanNote(result.answerId, feynman);
      setFeynmanSaved(true);
    } finally {
      setFeynmanSaving(false);
    }
  };

  const handleValidateFeynman = async () => {
    if (feynman.trim().length < 10) return;
    setFeynmanLoading(true);
    setFeynmanNotice(null);
    try {
      const res = await fetch("/api/ai/feynman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answerId: result?.answerId,
          questionId: current.id,
          note: feynman,
        }),
      });
      const json = await res.json();
      if (json.aiAvailable === false) {
        setFeynmanNotice(
          json.message ??
            "IA opcional não configurada. Sua nota Feynman funciona e fica salva normalmente sem IA.",
        );
        return;
      }
      if (res.ok && json.feedback) setFeynmanAi(json.feedback);
    } finally {
      setFeynmanLoading(false);
    }
  };

  const openFlashcardModal = () => {
    setFcFront(
      `(${current.exam_year} · ${current.discipline}) ${current.topic}: Qual é o conceito central cobrado nesta questão?`,
    );
    const trimmedFeynman = feynman.trim();
    if (trimmedFeynman.length > 0) {
      setFcBack(
        `Gabarito ${current.correct_option ?? "-"}.\n\nMinha síntese (Feynman):\n${trimmedFeynman}`,
      );
    } else if (explanation?.data.pilula_teoria) {
      setFcBack(explanation.data.pilula_teoria);
    } else {
      setFcBack(
        `Gabarito oficial: ${current.correct_option ?? "-"}.\n\n${current.statement_md}`,
      );
    }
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
      setTimeout(() => setFcOpen(false), 700);
    } finally {
      setFcSaving(false);
    }
  };

  const incidence = getIncidenceBadge(current.incidence_weight);

  return (
    <>
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Question Card */}
        <div className="lg:col-span-7 border border-border rounded-lg p-5 sm:p-6 bg-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                ENEM {current.exam_year} · Q{current.number}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {current.area} · {current.discipline} · {current.topic}
              </span>
              {current.language && (
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded border border-border text-muted-foreground">
                  {current.language}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
              <span>
                {index + 1} / {totalCount}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={index === 0}
                onClick={onPrev}
                aria-label="Questão anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={index >= totalCount - 1}
                onClick={onNext}
                aria-label="Próxima questão"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="exam-reading-prose space-y-4">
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

          {/* Alternatives */}
          <div className="space-y-2 pt-2">
            {current.alternatives_json?.map((alt) => {
              const isCrossed = crossed.has(alt.letter);
              const isSelected = selected === alt.letter;
              const isOfficial = result && result.correctOption === alt.letter;
              const isWrongSelected =
                result && isSelected && !result.isCorrect && !result.isAnnulled;

              return (
                <div
                  key={alt.letter}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (!result) toggleCross(alt.letter);
                  }}
                  className={cn(
                    "flex items-start gap-2.5 p-3 rounded-md border transition",
                    isOfficial
                      ? "border-emerald-600/60 dark:border-emerald-500/70 bg-emerald-500/10"
                      : isWrongSelected
                        ? "border-destructive bg-destructive/10"
                        : isSelected
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background/60 hover:border-muted-foreground/60",
                    isCrossed && !result && "opacity-45",
                  )}
                >
                  <button
                    type="button"
                    disabled={Boolean(result)}
                    onClick={() => setSelected(alt.letter as "A" | "B" | "C" | "D" | "E")}
                    className="flex-1 flex items-start gap-3 text-left min-w-0"
                  >
                    <span
                      className={cn(
                        "font-mono text-xs font-semibold w-6 h-6 rounded border flex items-center justify-center shrink-0 mt-0.5",
                        isOfficial
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-foreground",
                      )}
                    >
                      {alt.letter}
                    </span>
                    <div
                      className={cn(
                        "text-sm flex-1 min-w-0 text-foreground",
                        isCrossed && !result && "line-through",
                      )}
                    >
                      {alt.text && <MarkdownMath content={alt.text} />}
                      {alt.file && <QuestionImage src={alt.file} alt={`Alt ${alt.letter}`} />}
                    </div>
                  </button>

                  {!result && (
                    <button
                      type="button"
                      onClick={() => toggleCross(alt.letter)}
                      title="Riscar alternativa (ou clique direito)"
                      aria-label={`Riscar alternativa ${alt.letter}`}
                      className="p-1.5 text-muted-foreground hover:text-foreground shrink-0"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Active Recall Confidence + Submit */}
          {!result ? (
            <div className="border-t border-border pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground mr-1">Segurança:</span>
                {(
                  [
                    { id: "certeza", label: "Certeza" },
                    { id: "duvida_chute", label: "Dúvida / Chute" },
                    { id: "nao_sabia", label: "Não sabia" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setConfidence(c.id)}
                    className={cn(
                      "px-2.5 py-1 rounded text-xs border transition",
                      confidence === c.id
                        ? "border-primary bg-primary/15 text-foreground font-medium"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <Button type="button" disabled={!selected} onClick={handleConfirm}>
                Confirmar resposta
              </Button>
            </div>
          ) : (
            <div className="border-t border-border pt-4 space-y-4">
              {/* Official Answer + Incidence Strip */}
              <div className="rounded-md border border-border bg-background/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {result.isCorrect ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        <Check className="w-4 h-4" />
                        {result.isAnnulled
                          ? "Questão anulada pelo INEP"
                          : `Correta! Gabarito oficial: ${result.correctOption}`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-destructive">
                        <X className="w-4 h-4" />
                        Incorreta · Gabarito oficial: {result.correctOption}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        const next = !isFav;
                        setIsFav(next);
                        await toggleFavorite(result.answerId, next);
                      }}
                    >
                      <Bookmark
                        className={cn(
                          "w-3.5 h-3.5 mr-1.5",
                          isFav && "fill-primary text-primary",
                        )}
                      />
                      {isFav ? "Favorita" : "Favoritar"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={openFlashcardModal}
                    >
                      <Layers className="w-3.5 h-3.5 mr-1.5" />
                      Criar Flashcard
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded border",
                      incidence.tone,
                    )}
                  >
                    <TrendingUp className="w-3 h-3" />
                    {incidence.label}
                  </span>
                  <span className="px-2 py-0.5 rounded border border-border bg-secondary text-secondary-foreground">
                    {AREA_LABELS[current.area].name}
                  </span>
                  <span className="text-muted-foreground">
                    {current.discipline} · {current.topic}
                  </span>
                </div>
              </div>

              {(!result.isCorrect || confidence !== "certeza") && (
                <div className="rounded-md border border-border bg-background/60 p-3 space-y-2">
                  <p className="text-xs font-medium text-foreground">
                    Adicionada à Revisão Espaçada (SM-2). Qual foi o motivo principal?
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "base_teorica", label: "Base teórica" },
                        { id: "interpretacao", label: "Interpretação" },
                        { id: "distrator_pegadinha", label: "Distrator / Pegadinha" },
                        { id: "atencao_calculo", label: "Atenção / Cálculo" },
                        { id: "tempo", label: "Tempo" },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleSelectErrorReason(r.id)}
                        className={cn(
                          "px-2.5 py-1 rounded text-xs border transition",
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
            </div>
          )}
        </div>

        {/* Right Column: Apoio Imediato Sem IA + Bloco Feynman + Camada Opcional de IA */}
        <div className="lg:col-span-5 space-y-5">
          {/* Apoio Imediato do Acervo (100% Sem IA) */}
          <div className="border border-border rounded-lg p-5 bg-card space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-medium text-foreground">
                  Apoio Imediato do Acervo
                </h2>
                <p className="text-xs text-muted-foreground">
                  Fórmulas e flashcards relacionados à disciplina e assunto — 100% sem IA
                </p>
              </div>
              <BookOpen className="w-4 h-4 text-primary shrink-0 mt-1" />
            </div>

            {!result ? (
              <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                Responda à questão para desbloquear automaticamente fórmulas em KaTeX e
                flashcards de revisão relacionados a{" "}
                <strong className="text-foreground">
                  {current.discipline} ({current.topic})
                </strong>
                .
              </div>
            ) : supportLoading ? (
              <div className="text-xs text-muted-foreground font-mono py-3">
                Buscando fórmulas e flashcards relacionados no acervo...
              </div>
            ) : (
              <div className="space-y-4">
                {/* Fórmulas relacionadas */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
                      <FunctionSquare className="w-3.5 h-3.5 text-primary" />
                      Fórmulas Relacionadas ({supportFormulas.length})
                    </span>
                    <Link href="/formulas" className="text-primary hover:underline text-[11px]">
                      Ver catálogo →
                    </Link>
                  </div>

                  {supportFormulas.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Nenhuma fórmula direta para esta área — explore os flashcards abaixo.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {supportFormulas.map((f) => (
                        <div
                          key={f.id}
                          className="border border-border rounded-md p-3 bg-background/60 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-foreground">
                              {f.title}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {f.topic}
                            </span>
                          </div>
                          <div className="rounded border border-border/70 bg-secondary/40 px-2.5 py-1.5 text-center overflow-x-auto">
                            <MarkdownMath content={`$$${f.latex}$$`} />
                          </div>
                          {f.when_to_use && (
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                              <strong className="text-foreground">Uso: </strong>
                              {f.when_to_use}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Flashcards interativos (flip frente/verso) */}
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-primary" />
                      Flashcards Relacionados ({supportFlashcards.length})
                    </span>
                    <Link href="/revisao" className="text-primary hover:underline text-[11px]">
                      Ir para Revisão →
                    </Link>
                  </div>

                  {supportFlashcards.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Nenhum flashcard prévio neste assunto. Crie o primeiro em 1 clique!
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {supportFlashcards.map((fc) => {
                        const flipped = flippedCards.has(fc.id);
                        const queued = queuedFlashcards.has(fc.id);
                        return (
                          <div
                            key={fc.id}
                            className="border border-border rounded-md p-3 bg-background/60 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] uppercase text-muted-foreground">
                                {flipped ? "Verso (Resposta)" : "Frente (Pergunta)"} · {fc.topic}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => toggleFlipCard(fc.id)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border text-[11px] text-foreground hover:bg-secondary transition-colors"
                                >
                                  <RotateCw className="w-3 h-3" />
                                  {flipped ? "Ver frente" : "Virar"}
                                </button>
                                <button
                                  type="button"
                                  disabled={queued}
                                  onClick={async () => {
                                    await addFlashcardToQueue(fc.id);
                                    setQueuedFlashcards((prev) => new Set(prev).add(fc.id));
                                  }}
                                  title="Adicionar à fila de revisão"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-60"
                                >
                                  {queued ? (
                                    <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                                  ) : (
                                    <Plus className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleFlipCard(fc.id)}
                              className="w-full text-left text-xs text-foreground"
                            >
                              <MarkdownMath
                                content={flipped ? fc.back_md : fc.front_md}
                                className="text-xs"
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bloco Feynman (100% funcional sem IA) */}
          <div className="border border-border rounded-lg p-5 bg-card space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-medium text-foreground">
                  Bloco Feynman
                </h2>
                <p className="text-xs text-muted-foreground">
                  Explique o conceito com suas palavras — fica salvo na sua revisão e pré-preenche flashcards.
                </p>
              </div>
              {!aiEnabled && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded border border-border bg-secondary text-muted-foreground shrink-0">
                  100% sem IA
                </span>
              )}
            </div>

            <Textarea
              rows={4}
              value={feynman}
              onChange={(e) => {
                setFeynman(e.target.value);
                setFeynmanSaved(false);
              }}
              placeholder="Ex.: O segredo dessa questão é identificar que a grandeza cresce proporcionalmente ao quadrado..."
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={feynmanSaved ? "secondary" : "default"}
                size="sm"
                disabled={!result || !feynman.trim() || feynmanSaving}
                onClick={handleSaveFeynman}
              >
                {feynmanSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-700 dark:text-emerald-400" />
                    Salvo na Revisão
                  </>
                ) : feynmanSaving ? (
                  "Salvando..."
                ) : (
                  "Salvar nota Feynman"
                )}
              </Button>

              {result && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={openFlashcardModal}
                >
                  <Layers className="w-3.5 h-3.5 mr-1.5" />
                  Criar Flashcard
                </Button>
              )}

              {aiEnabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={feynmanLoading || feynman.trim().length < 10}
                  onClick={handleValidateFeynman}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  {feynmanLoading ? "Validando..." : "Validar com IA"}
                </Button>
              )}
            </div>

            {!result && (
              <p className="text-[11px] text-muted-foreground">
                Confirme sua resposta na questão para vincular e salvar a nota Feynman no banco.
              </p>
            )}

            {feynmanSaved && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Nota Feynman salva! Ela será exibida automaticamente quando você revisar esta
                questão em{" "}
                <Link href="/revisao" className="underline font-medium">
                  Revisão
                </Link>
                .
              </p>
            )}

            {feynmanNotice && (
              <p className="text-xs text-muted-foreground border border-border rounded p-2.5 bg-secondary/40">
                {feynmanNotice}
              </p>
            )}

            {feynmanAi && (
              <div className="border-t border-border pt-3 space-y-2 text-xs">
                <div className="font-mono text-primary font-medium">
                  Clareza: {feynmanAi.clareza}
                </div>
                <p className="text-foreground">{feynmanAi.precisao_conceitual}</p>
                {feynmanAi.lacunas.length > 0 && (
                  <ul className="list-disc pl-4 text-muted-foreground">
                    {feynmanAi.lacunas.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                )}
                <p className="text-muted-foreground">
                  <strong className="text-foreground">Dica: </strong>
                  {feynmanAi.sugestao_melhoria}
                </p>
              </div>
            )}
          </div>

          {/* Camada Extra de IA: Professor IA */}
          <div className="border border-border rounded-lg p-5 bg-card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-lg font-medium text-foreground">
                    Professor IA
                  </h2>
                  {!aiEnabled && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded border border-border bg-secondary text-muted-foreground">
                      IA opcional não configurada
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {aiEnabled
                    ? "Resolução estruturada + análise dos 5 distratores (com cache global)"
                    : hasCachedAi
                      ? "Explicação já disponível no cache global — sem consumo de IA"
                      : "Recurso extra opcional. Todo o estudo acima funciona 100% sem IA."}
                </p>
              </div>

              {(aiEnabled || hasCachedAi) && (
                <Button
                  type="button"
                  size="sm"
                  variant={aiEnabled ? "default" : "outline"}
                  onClick={handleExplain}
                  disabled={aiLoading}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  {aiLoading
                    ? "Carregando..."
                    : hasCachedAi && !aiEnabled
                      ? "Ver cache"
                      : "Explicar"}
                </Button>
              )}
            </div>

            {aiNotice && (
              <p className="text-xs text-muted-foreground border border-border rounded p-2.5 bg-secondary/40">
                {aiNotice}
              </p>
            )}

            {aiError && (
              <p className="text-xs text-destructive border border-destructive/40 rounded p-2.5 bg-destructive/10">
                {aiError}
              </p>
            )}

            {explanation && (
              <div className="space-y-4 pt-2 border-t border-border text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-secondary text-secondary-foreground">
                    {explanation.data.raio_x.disciplina} · {explanation.data.raio_x.assunto} ·{" "}
                    {explanation.data.raio_x.nivel_dificuldade}
                  </span>
                  <span className="font-mono text-[10px] text-primary">
                    {explanation.cached ? "Cache Global" : explanation.modelVersion}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    1. Leitura Estratégica
                  </p>
                  <MarkdownMath content={explanation.data.leitura_estrategica} />
                </div>

                <div className="space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    2. Resolução Passo a Passo
                  </p>
                  <MarkdownMath content={explanation.data.resolucao_passo_a_passo} />
                </div>

                <div className="space-y-1.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    3. Análise dos Distratores
                  </p>
                  <div className="space-y-1.5 text-xs">
                    {(["A", "B", "C", "D", "E"] as const).map((l) => (
                      <div
                        key={l}
                        className="border border-border rounded p-2 bg-background/60"
                      >
                        <strong className="font-mono text-primary">{l}) </strong>
                        <span className="text-muted-foreground">
                          {explanation.data.analise_distratores[l]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-primary/40 bg-primary/10 p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-primary">
                    Pílula de Teoria
                  </p>
                  <MarkdownMath
                    content={explanation.data.pilula_teoria}
                    className="text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog open={fcOpen} onOpenChange={setFcOpen}>
        <DialogContent className="bg-card border-border">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">
              Criar Flashcard da Questão
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="font-mono text-[11px] text-muted-foreground">
              {current.area} · {current.discipline} · {current.topic}
            </p>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Frente (Pergunta)</label>
              <Textarea rows={3} value={fcFront} onChange={(e) => setFcFront(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                Verso (Resposta / Síntese Feynman)
              </label>
              <Textarea rows={4} value={fcBack} onChange={(e) => setFcBack(e.target.value)} />
            </div>
            <Button
              type="button"
              disabled={fcSaving || !fcFront.trim() || !fcBack.trim()}
              onClick={handleCreateFlashcard}
              className="w-full"
            >
              {fcSaved
                ? "Adicionado à Fila de Revisão!"
                : fcSaving
                  ? "Salvando..."
                  : "Salvar Flashcard na Fila"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StudyWorkspace({
  questions,
  initialFilters,
  availableTopics,
  answeredIds,
  wrongIds,
  guessedIds,
  favoriteIds,
  cachedExplanationIds,
  aiEnabled,
}: StudyWorkspaceProps) {
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [index, setIndex] = useState(0);

  const cachedSet = useMemo(() => new Set(cachedExplanationIds), [cachedExplanationIds]);
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const filteredList = useMemo(() => {
    const ansSet = new Set(answeredIds);
    const errSet = new Set(wrongIds);
    const guessSet = new Set(guessedIds);

    return questions.filter((item) => {
      if (filters.status === "unanswered" && ansSet.has(item.id)) return false;
      if (filters.status === "wrong" && !errSet.has(item.id)) return false;
      if (filters.status === "guessed" && !guessSet.has(item.id)) return false;
      if (filters.status === "favorite" && !favoriteSet.has(item.id)) return false;
      return true;
    });
  }, [questions, filters.status, answeredIds, wrongIds, guessedIds, favoriteSet]);

  const safeIndex = Math.min(index, Math.max(0, filteredList.length - 1));
  const current = filteredList[safeIndex] ?? null;

  const applyServerFilters = (next: typeof filters) => {
    setFilters(next);
    setIndex(0);
    const params = new URLSearchParams();
    if (next.area) params.set("area", next.area);
    if (next.year) params.set("year", next.year);
    if (next.app) params.set("app", next.app);
    if (next.topic) params.set("topic", next.topic);
    if (next.sort) params.set("sort", next.sort);
    if (next.status) params.set("status", next.status);
    if (next.q) params.set("q", next.q);
    router.push(`/estudar?${params.toString()}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Filter Bar */}
      <div className="border border-border rounded-lg p-4 bg-card grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <select
          value={filters.area}
          onChange={(e) => applyServerFilters({ ...filters, area: e.target.value, topic: "" })}
          className="h-9 rounded-md border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">Todas as Áreas</option>
          <option value="LC">Linguagens (LC)</option>
          <option value="CH">Humanas (CH)</option>
          <option value="CN">Natureza (CN)</option>
          <option value="MT">Matemática (MT)</option>
        </select>

        <select
          value={filters.year}
          onChange={(e) => applyServerFilters({ ...filters, year: e.target.value })}
          className="h-9 rounded-md border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">Todos os Anos</option>
          {Array.from({ length: 18 }, (_, i) => 2026 - i).map((y) => (
            <option key={y} value={String(y)}>
              ENEM {y}
            </option>
          ))}
        </select>

        <select
          value={filters.app}
          onChange={(e) => applyServerFilters({ ...filters, app: e.target.value })}
          className="h-9 rounded-md border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">Aplicação (Todas)</option>
          <option value="regular">Regular (1ª Aplic.)</option>
          <option value="ppl">PPL (2ª Aplic.)</option>
          <option value="digital">Digital</option>
        </select>

        <select
          value={filters.topic}
          onChange={(e) => applyServerFilters({ ...filters, topic: e.target.value })}
          className="h-9 rounded-md border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="">Todos os Assuntos</option>
          {availableTopics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={filters.sort}
          onChange={(e) => applyServerFilters({ ...filters, sort: e.target.value })}
          className="h-9 rounded-md border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="incidence">Mais Cobrados</option>
          <option value="recent">Mais Recentes</option>
          <option value="random">Aleatório</option>
        </select>

        <select
          value={filters.status}
          onChange={(e) => {
            setFilters({ ...filters, status: e.target.value });
            setIndex(0);
          }}
          className="h-9 rounded-md border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="all">Status: Todas</option>
          <option value="unanswered">Não feitas</option>
          <option value="wrong">Erradas</option>
          <option value="guessed">Chutadas / Dúvida</option>
          <option value="favorite">Favoritas</option>
        </select>

        <div className="flex gap-1.5 col-span-2 sm:col-span-4 lg:col-span-1">
          <Input
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && applyServerFilters(filters)}
            placeholder="Buscar texto..."
            className="h-9 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-9 px-3 text-xs"
            onClick={() => applyServerFilters(filters)}
          >
            Ir
          </Button>
        </div>
      </div>

      {!current ? (
        <div className="border border-border rounded-lg p-12 bg-card text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            Nenhuma questão encontrada com os filtros atuais.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              applyServerFilters({
                area: "",
                year: "",
                app: "",
                topic: "",
                sort: "incidence",
                status: "all",
                q: "",
              })
            }
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <QuestionStudyPanel
          key={current.id}
          current={current}
          index={safeIndex}
          totalCount={filteredList.length}
          initialFavorite={favoriteSet.has(current.id)}
          hasCachedAi={cachedSet.has(current.id)}
          aiEnabled={aiEnabled}
          onPrev={() => setIndex((i) => Math.max(0, i - 1))}
          onNext={() => setIndex((i) => Math.min(filteredList.length - 1, i + 1))}
        />
      )}
    </div>
  );
}
