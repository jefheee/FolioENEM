"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Scissors,
  Sparkles,
  X,
} from "lucide-react";
import {
  createFlashcardFromQuestion,
  saveFeynmanNote,
  submitAnswer,
  toggleFavorite,
  updateErrorReason,
} from "@/app/actions/study";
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
}

export function StudyWorkspace({
  questions,
  initialFilters,
  availableTopics,
  answeredIds,
  wrongIds,
  guessedIds,
  favoriteIds,
}: StudyWorkspaceProps) {
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [index, setIndex] = useState(0);

  // Per-question interaction state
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
  const [isFav, setIsFav] = useState(false);

  // AI Explanation
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<{
    data: ExplanationData;
    cached: boolean;
    modelVersion: string;
  } | null>(null);

  // Feynman
  const [feynman, setFeynman] = useState("");
  const [feynmanSaved, setFeynmanSaved] = useState(false);
  const [feynmanAi, setFeynmanAi] = useState<{
    clareza: string;
    precisao_conceitual: string;
    lacunas: string[];
    sugestao_melhoria: string;
  } | null>(null);
  const [feynmanLoading, setFeynmanLoading] = useState(false);

  // Flashcard modal
  const [fcOpen, setFcOpen] = useState(false);
  const [fcFront, setFcFront] = useState("");
  const [fcBack, setFcBack] = useState("");
  const [fcSaved, setFcSaved] = useState(false);

  const startedAtRef = useRef<number>(Date.now());

  const filteredList = useMemo(() => {
    const ansSet = new Set(answeredIds);
    const errSet = new Set(wrongIds);
    const guessSet = new Set(guessedIds);
    const favSet = new Set(favoriteIds);

    return questions.filter((item) => {
      if (filters.status === "unanswered" && ansSet.has(item.id)) return false;
      if (filters.status === "wrong" && !errSet.has(item.id)) return false;
      if (filters.status === "guessed" && !guessSet.has(item.id)) return false;
      if (filters.status === "favorite" && !favSet.has(item.id)) return false;
      return true;
    });
  }, [questions, filters.status, answeredIds, wrongIds, guessedIds, favoriteIds]);

  const current = filteredList[index] ?? null;

  useEffect(() => {
    setSelected(null);
    setCrossed(new Set());
    setConfidence("certeza");
    setResult(null);
    setErrorReason(null);
    setIsFav(current ? favoriteIds.includes(current.id) : false);
    setExplanation(null);
    setAiError(null);
    setFeynman("");
    setFeynmanSaved(false);
    setFeynmanAi(null);
    startedAtRef.current = Date.now();
  }, [current?.id]);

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

  const toggleCross = (letter: string) => {
    setCrossed((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!current || !selected) return;
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const res = await submitAnswer({
      questionId: current.id,
      selectedOption: selected,
      confidenceLevel: confidence,
      timeSpentSeconds: elapsed,
    });
    setResult(res);
  };

  const handleSelectErrorReason = async (reason: "base_teorica" | "interpretacao" | "distrator_pegadinha" | "atencao_calculo" | "tempo") => {
    if (!result) return;
    setErrorReason(reason);
    await updateErrorReason({ answerId: result.answerId, errorReason: reason });
  };

  const handleExplain = async () => {
    if (!current) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: current.id }),
      });
      const json = await res.json();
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

  const handleValidateFeynman = async () => {
    if (!current || feynman.trim().length < 10) return;
    setFeynmanLoading(true);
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
      if (res.ok) setFeynmanAi(json.feedback);
    } finally {
      setFeynmanLoading(false);
    }
  };

  const openFlashcardModal = () => {
    if (!current) return;
    setFcFront(`(${current.exam_year} · ${current.discipline}) ${current.topic}: Qual o conceito central desta questão?`);
    setFcBack(explanation?.data.pilula_teoria ?? `Gabarito ${current.correct_option ?? "-"}. ${current.statement_md}`);
    setFcSaved(false);
    setFcOpen(true);
  };

  const handleCreateFlashcard = async () => {
    if (!current) return;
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
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Filter Bar */}
      <div className="border border-border rounded-lg p-4 bg-card grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <select
          value={filters.area}
          onChange={(e) => applyServerFilters({ ...filters, area: e.target.value, topic: "" })}
          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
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
          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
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
          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
        >
          <option value="">Aplicação (Todas)</option>
          <option value="regular">Regular (1ª Aplic.)</option>
          <option value="ppl">PPL (2ª Aplic.)</option>
          <option value="digital">Digital</option>
        </select>

        <select
          value={filters.topic}
          onChange={(e) => applyServerFilters({ ...filters, topic: e.target.value })}
          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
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
          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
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
          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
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
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Question Card */}
          <div className="lg:col-span-7 border border-border rounded-lg p-6 bg-card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-secondary border border-border">
                  ENEM {current.exam_year} · Q{current.number}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {current.area} · {current.discipline} · {current.topic}
                </span>
                {current.language && (
                  <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded border border-border">
                    {current.language}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <span>
                  {index + 1} / {filteredList.length}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  disabled={index >= filteredList.length - 1}
                  onClick={() => setIndex((i) => Math.min(filteredList.length - 1, i + 1))}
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
                <div className="font-medium pt-1">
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
                      toggleCross(alt.letter);
                    }}
                    className={cn(
                      "flex items-start gap-3 p-3 rounded-md border transition",
                      isOfficial
                        ? "border-emerald-500/70 bg-emerald-500/10"
                        : isWrongSelected
                          ? "border-destructive bg-destructive/10"
                          : isSelected
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background/40 hover:border-muted-foreground/50",
                      isCrossed && !result && "opacity-45",
                    )}
                  >
                    <button
                      type="button"
                      disabled={Boolean(result)}
                      onClick={() => setSelected(alt.letter as "A" | "B" | "C" | "D" | "E")}
                      className="flex-1 flex items-start gap-3 text-left"
                    >
                      <span className="font-mono text-xs font-semibold w-6 h-6 rounded border border-border flex items-center justify-center shrink-0 mt-0.5">
                        {alt.letter}
                      </span>
                      <div className={cn("text-sm flex-1", isCrossed && !result && "line-through")}>
                        {alt.text && <MarkdownMath content={alt.text} />}
                        {alt.file && <QuestionImage src={alt.file} alt={`Alt ${alt.letter}`} />}
                      </div>
                    </button>

                    {!result && (
                      <button
                        type="button"
                        onClick={() => toggleCross(alt.letter)}
                        title="Riscar alternativa (ou clique direito)"
                        className="p-1 text-muted-foreground hover:text-foreground"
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
                <div className="flex items-center gap-1.5">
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
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  disabled={!selected}
                  onClick={handleConfirm}
                >
                  Confirmar resposta
                </Button>
              </div>
            ) : (
              <div className="border-t border-border pt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {result.isCorrect ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-400">
                        <Check className="w-4 h-4" />
                        {result.isAnnulled
                          ? "Questão anulada pelo INEP"
                          : `Correta! Gabarito ${result.correctOption}`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-destructive">
                        <X className="w-4 h-4" />
                        Incorreta. Gabarito oficial: {result.correctOption}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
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
                      <Bookmark className={cn("w-3.5 h-3.5 mr-1.5", isFav && "fill-primary text-primary")} />
                      {isFav ? "Favorita" : "Favoritar"}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={openFlashcardModal}>
                      <Layers className="w-3.5 h-3.5 mr-1.5" />
                      Flashcard
                    </Button>
                  </div>
                </div>

                {(!result.isCorrect || confidence !== "certeza") && (
                  <div className="rounded-md border border-border bg-background/50 p-3 space-y-2">
                    <p className="text-xs font-medium">
                      Adicionada à Revisão Espaçada. Qual foi o motivo principal?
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
                              ? "border-primary bg-primary/15 text-foreground"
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

          {/* Right Column: Professor IA + Feynman */}
          <div className="lg:col-span-5 space-y-5">
            <div className="border border-border rounded-lg p-5 bg-card space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-medium">
                    Explicação do Professor (IA)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Resolução estruturada no padrão de cursinho + análise dos 5 distratores
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExplain}
                  disabled={aiLoading}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  {aiLoading ? "Analisando..." : "Explicar"}
                </Button>
              </div>

              {aiError && (
                <p className="text-xs text-destructive border border-destructive/40 rounded p-2.5">
                  {aiError}
                </p>
              )}

              {explanation && (
                <div className="space-y-4 pt-2 border-t border-border text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-secondary">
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
                        <div key={l} className="border border-border rounded p-2 bg-background/40">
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
                    <MarkdownMath content={explanation.data.pilula_teoria} className="text-xs" />
                  </div>
                </div>
              )}
            </div>

            {/* Bloco Feynman */}
            <div className="border border-border rounded-lg p-5 bg-card space-y-3">
              <div>
                <h2 className="font-serif text-lg font-medium">Bloco Feynman</h2>
                <p className="text-xs text-muted-foreground">
                  Explique com suas próprias palavras o conceito desta questão para fixar.
                </p>
              </div>
              <Textarea
                rows={4}
                value={feynman}
                onChange={(e) => {
                  setFeynman(e.target.value);
                  setFeynmanSaved(false);
                }}
                placeholder="Ex.: Nessa questão a fórmula da potência com tensão constante mostra que..."
              />
              <div className="flex flex-wrap items-center gap-2">
                {result && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await saveFeynmanNote(result.answerId, feynman);
                      setFeynmanSaved(true);
                    }}
                  >
                    {feynmanSaved ? "Nota salva" : "Salvar nota"}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={feynmanLoading || feynman.trim().length < 10}
                  onClick={handleValidateFeynman}
                >
                  {feynmanLoading ? "Validando..." : "Validar entendimento com IA"}
                </Button>
              </div>

              {feynmanAi && (
                <div className="border-t border-border pt-3 space-y-2 text-xs">
                  <div className="font-mono text-primary">
                    Clareza: {feynmanAi.clareza}
                  </div>
                  <p>{feynmanAi.precisao_conceitual}</p>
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
          </div>
        </div>
      )}

      <Dialog open={fcOpen} onOpenChange={setFcOpen}>
        <DialogContent className="bg-card border-border">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">
              Transformar em Flashcard
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Frente (Pergunta)</label>
              <Textarea rows={3} value={fcFront} onChange={(e) => setFcFront(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Verso (Resposta)</label>
              <Textarea rows={4} value={fcBack} onChange={(e) => setFcBack(e.target.value)} />
            </div>
            <Button type="button" onClick={handleCreateFlashcard} className="w-full">
              {fcSaved ? "Adicionado à Revisão!" : "Salvar Flashcard na Fila"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
