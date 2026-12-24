"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import katex from "katex";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FormulaItem {
  id: string;
  area: string;
  discipline: string;
  topic: string;
  title: string;
  latex: string;
  variables_json: Array<{ symbol: string; meaning: string; unit?: string }>;
  when_to_use: string;
  common_trap: string;
}

type FormulaLevel = "Fácil" | "Médio" | "Difícil";

const CORE_DISCIPLINES = ["Matemática", "Física", "Química", "Biologia"] as const;
const DISCIPLINE_OPTIONS = [
  "Todas",
  "Matemática",
  "Física",
  "Química",
  "Biologia",
  "Outras",
] as const;
const LEVEL_OPTIONS = ["Todos", "Fácil", "Médio", "Difícil"] as const;
const LEVEL_ORDER: Record<FormulaLevel, number> = {
  "Fácil": 0,
  "Médio": 1,
  "Difícil": 2,
};
const PAGE_SIZE = 9;

function normalizeDisc(d: string): string {
  const clean = d.trim();
  if ((CORE_DISCIPLINES as readonly string[]).includes(clean)) return clean;
  return "Outras";
}

/**
 * Classifica deterministicamente o nível da fórmula pela complexidade do LaTeX e variáveis.
 */
function classifyFormulaLevel(f: FormulaItem): FormulaLevel {
  const latex = f.latex || "";
  const varsCount = Array.isArray(f.variables_json) ? f.variables_json.length : 0;
  let score = 0;

  if (latex.length > 36) score += 2;
  else if (latex.length > 18) score += 1;

  if (/\\(frac|sqrt|sum|int|log|ln|lim|binom|vec|Delta)/.test(latex)) score += 1;
  if (/(\^|_|\{|\})/.test(latex) && latex.length > 24) score += 1;
  if (varsCount >= 4) score += 1;

  const topicLower = f.topic.toLowerCase();
  if (
    /eletromagnetismo|termodinâmica|óptica|logaritmo|combinatória|probabilidade|estequiometria|equilíbrio|cinética|orgânica/.test(
      topicLower,
    )
  ) {
    score += 1;
  }

  if (score >= 4) return "Difícil";
  if (score >= 2) return "Médio";
  return "Fácil";
}

function KatexBlock({ latex, display = true }: { latex: string; display?: boolean }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
      });
    } catch {
      return latex;
    }
  }, [latex, display]);

  return (
    <div
      className="overflow-x-auto py-0.5"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function FormulasCatalog({ formulas }: { formulas: FormulaItem[] }) {
  const [discipline, setDiscipline] = useState<string>("Todas");
  const [topic, setTopic] = useState<string>("Todos");
  const [level, setLevel] = useState<string>("Todos");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [expandedVars, setExpandedVars] = useState<Set<string>>(() => new Set());

  // Flashcard study mode
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);

  const enriched = useMemo(
    () =>
      formulas.map((f) => ({
        ...f,
        normDiscipline: normalizeDisc(f.discipline),
        level: classifyFormulaLevel(f),
      })),
    [formulas],
  );

  const availableTopics = useMemo(() => {
    const set = new Set<string>();
    for (const f of enriched) {
      if (discipline === "Todas" || f.normDiscipline === discipline) {
        if (f.topic) set.add(f.topic);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [enriched, discipline]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter((f) => {
        if (discipline !== "Todas" && f.normDiscipline !== discipline) return false;
        if (topic !== "Todos" && f.topic !== topic) return false;
        if (level !== "Todos" && f.level !== level) return false;
        if (!q) return true;
        return (
          f.title.toLowerCase().includes(q) ||
          f.topic.toLowerCase().includes(q) ||
          f.when_to_use.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] ||
          a.title.localeCompare(b.title, "pt-BR"),
      );
  }, [enriched, discipline, topic, level, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paged = filtered.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  const activeCard = filtered[Math.min(fcIndex, Math.max(0, filtered.length - 1))] ?? null;

  if (flashcardMode) {
    return (
      <div className="h-full flex flex-col gap-4 p-4 sm:p-6 max-w-4xl mx-auto overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-primary">
              Modo Flashcards · Fórmulas
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {filtered.length > 0 ? `${fcIndex + 1} / ${filtered.length}` : "0"}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFlashcardMode(false)}
          >
            <X className="w-3.5 h-3.5" />
            Voltar ao Catálogo
          </Button>
        </div>

        {!activeCard ? (
          <div className="flex-1 rounded-xl border border-border bg-card flex items-center justify-center text-sm text-muted-foreground">
            Nenhuma fórmula filtrada para estudar.
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-4">
            <div
              className="flex-1 min-h-0 relative cursor-pointer"
              style={{ perspective: "1200px" }}
              onClick={() => setFcFlipped((v) => !v)}
            >
              <motion.div
                className="w-full h-full relative"
                animate={{ rotateY: fcFlipped ? 180 : 0 }}
                transition={{ duration: 0.4, type: "spring", stiffness: 220, damping: 24 }}
                style={{ transformStyle: "preserve-3d" }}
              >
                {/* Front */}
                <div
                  className="absolute inset-0 rounded-xl border border-border bg-card p-6 sm:p-8 flex flex-col justify-between"
                  style={{ backfaceVisibility: "hidden" }}
                >
                  <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                    <span>
                      {activeCard.discipline} · {activeCard.topic}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground">
                      {activeCard.level}
                    </span>
                  </div>

                  <div className="my-auto text-center space-y-3">
                    <h2 className="font-heading text-2xl font-bold text-foreground">
                      {activeCard.title}
                    </h2>
                    {activeCard.when_to_use && (
                      <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                        {activeCard.when_to_use}
                      </p>
                    )}
                  </div>

                  <div className="text-center text-xs font-mono text-primary inline-flex items-center justify-center gap-1.5">
                    <RotateCw className="w-3.5 h-3.5" />
                    Clique para revelar a fórmula
                  </div>
                </div>

                {/* Back */}
                <div
                  className="absolute inset-0 rounded-xl border border-primary/40 bg-card p-6 sm:p-8 flex flex-col justify-between overflow-y-auto folio-scroll"
                  style={{
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                  }}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-primary font-semibold">FÓRMULA</span>
                    <span className="text-muted-foreground">{activeCard.title}</span>
                  </div>

                  <div className="my-auto space-y-4">
                    <div className="rounded-xl border border-border bg-secondary/40 p-5 text-center text-lg">
                      <KatexBlock latex={activeCard.latex} />
                    </div>

                    {Array.isArray(activeCard.variables_json) &&
                      activeCard.variables_json.length > 0 && (
                        <div className="grid sm:grid-cols-2 gap-1.5 text-xs">
                          {activeCard.variables_json.slice(0, 6).map((v, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5"
                            >
                              <span className="font-mono text-primary shrink-0">
                                <KatexBlock latex={v.symbol} display={false} />
                              </span>
                              <span className="text-muted-foreground truncate">
                                {v.meaning}
                                {v.unit ? ` (${v.unit})` : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                    {activeCard.common_trap && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                        <strong>Pegadinha:</strong> {activeCard.common_trap}
                      </p>
                    )}
                  </div>

                  <div className="text-center text-xs font-mono text-muted-foreground">
                    Clique para voltar à frente
                  </div>
                </div>
              </motion.div>
            </div>

            <div className="shrink-0 flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={fcIndex === 0}
                onClick={() => {
                  setFcFlipped(false);
                  setFcIndex((i) => Math.max(0, i - 1));
                }}
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </Button>
              <Button
                type="button"
                variant="default"
                size="md"
                disabled={fcIndex >= filtered.length - 1}
                onClick={() => {
                  setFcFlipped(false);
                  setFcIndex((i) => Math.min(filtered.length - 1, i + 1));
                }}
              >
                Próxima
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-3 p-4 sm:p-5 max-w-7xl mx-auto overflow-hidden">
      {/* Single clean standardized filter bar (all controls h-9) */}
      <div className="shrink-0 flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card px-3 py-2">
        <select
          aria-label="Disciplina"
          value={discipline}
          onChange={(e) => {
            setDiscipline(e.target.value);
            setTopic("Todos");
            setPage(0);
          }}
          className="h-9 rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          {DISCIPLINE_OPTIONS.map((d) => (
            <option key={d} value={d}>
              {d === "Todas" ? "Todas Disciplinas" : d}
            </option>
          ))}
        </select>

        <select
          aria-label="Assunto"
          value={topic}
          onChange={(e) => {
            setTopic(e.target.value);
            setPage(0);
          }}
          className="h-9 max-w-[200px] rounded-lg border border-input bg-background text-foreground px-2.5 text-xs"
        >
          <option value="Todos">Todos Assuntos</option>
          {availableTopics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <div className="h-9 inline-flex items-center gap-0.5 rounded-lg bg-muted/70 p-1 shrink-0">
          {LEVEL_OPTIONS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => {
                setLevel(lvl);
                setPage(0);
              }}
              className={cn(
                "h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                level === lvl
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Buscar fórmula..."
            className="pl-8 h-9 text-xs"
          />
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={filtered.length === 0}
          onClick={() => {
            setFcIndex(0);
            setFcFlipped(false);
            setFlashcardMode(true);
          }}
          className="h-9 shrink-0 px-3 text-xs"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Praticar Flashcards</span>
        </Button>
      </div>

      {/* 9-card paginated grid with natural card height */}
      <div className="flex-1 min-h-0 overflow-y-auto folio-scroll pr-1">
        {paged.length === 0 ? (
          <div className="h-full rounded-xl border border-border bg-card flex items-center justify-center text-sm text-muted-foreground p-10">
            Nenhuma fórmula encontrada para os filtros selecionados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
            {paged.map((f) => {
              const vars = Array.isArray(f.variables_json) ? f.variables_json : [];
              const varsOpen = expandedVars.has(f.id);
              return (
                <div
                  key={f.id}
                  className="rounded-xl border border-border/75 bg-card p-3.5 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground truncate">
                      {f.discipline} · {f.topic}
                    </span>
                    <span
                      className={cn(
                        "font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0",
                        f.level === "Difícil"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : f.level === "Médio"
                            ? "bg-primary/15 text-primary"
                            : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                      )}
                    >
                      {f.level}
                    </span>
                  </div>

                  <h3 className="font-heading text-sm font-semibold text-foreground truncate">
                    {f.title}
                  </h3>

                  <div className="rounded-lg border border-border/60 bg-secondary/40 px-3 py-2 text-center text-foreground">
                    <KatexBlock latex={f.latex} />
                  </div>

                  {f.when_to_use && (
                    <p className="text-xs text-muted-foreground line-clamp-1 leading-snug">
                      <strong className="text-foreground">Uso: </strong>
                      {f.when_to_use}
                    </p>
                  )}

                  {vars.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedVars((prev) => {
                            const next = new Set(prev);
                            if (next.has(f.id)) next.delete(f.id);
                            else next.add(f.id);
                            return next;
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <ChevronDown
                          className={cn(
                            "w-3 h-3 transition-transform",
                            varsOpen && "rotate-180",
                          )}
                        />
                        <span>Variáveis ({vars.length})</span>
                      </button>

                      {varsOpen && (
                        <div className="mt-1.5 space-y-1 text-[11px]">
                          {vars.map((v, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 rounded bg-secondary/40 px-2 py-1"
                            >
                              <span className="font-mono text-primary shrink-0">
                                <KatexBlock latex={v.symbol} display={false} />
                              </span>
                              <span className="text-muted-foreground truncate">
                                {v.meaning}
                                {v.unit ? ` (${v.unit})` : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      <div className="shrink-0 flex items-center justify-between text-xs font-mono text-muted-foreground">
        <span>
          {filtered.length} fórmulas · Página {safePage + 1} de {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            aria-label="Página anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            aria-label="Próxima página"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
