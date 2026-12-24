"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  ClipboardCheck,
  FileText,
  Save,
  Sparkles,
} from "lucide-react";
import { saveEssayDraft, saveEssaySelfEvaluation } from "@/app/actions/essay";
import { useWorkspace } from "@/lib/store/workspace-store";
import {
  analyzeEssayLocally,
  C5_ELEMENTS,
  INEP_RUBRIC_COMPETENCIES,
  type C5ElementKey,
  type CompetencyKey,
  type CompetencyLevelScore,
  type LocalSelfEvaluationResult,
} from "@/lib/pedagogy/essay-local-analyzer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface EssayThemeRow {
  id: string;
  year: number;
  application_type: string;
  title: string;
  axis: string;
}

export interface ReferenceEssayRow {
  id: string;
  year: number;
  theme_title: string;
  author_label: string;
  essay_text: string;
  commentary_md: string;
}

export interface SavedEssayRow {
  id: string;
  exam_year: number | null;
  theme_title: string;
  draft_text: string;
  final_text: string;
  line_count: number;
  status: string;
  evaluation_mode?: string | null;
  total_score: number | null;
  c1_score: number | null;
  c2_score: number | null;
  c3_score: number | null;
  c4_score: number | null;
  c5_score: number | null;
  ai_feedback_json: GradeResult | LocalSelfEvaluationResult | null;
  created_at: string;
}

interface GradeResult {
  risk_alert: { has_risk: boolean; reason: string; evidence: string };
  c1: { score: number; justification: string; recurring_errors: string[] };
  c2: { score: number; justification: string; repertoire_evaluation: string };
  c3: { score: number; justification: string; project_strengths_and_gaps: string };
  c4: { score: number; justification: string; cohesion_notes: string };
  c5: {
    score: number;
    justification: string;
    elements: {
      agente: boolean;
      acao: boolean;
      meio_modo: boolean;
      efeito: boolean;
      detalhamento: boolean;
    };
  };
  highlights: Array<{
    excerpt: string;
    competence: string;
    issue: string;
    rewrite_suggestion: string;
  }>;
  overall_summary: string;
  priority_next_steps: string[];
}

const LEVELS: CompetencyLevelScore[] = [0, 40, 80, 120, 160, 200];

const DEFAULT_SCORES: Record<CompetencyKey, CompetencyLevelScore> = {
  c1: 120,
  c2: 120,
  c3: 120,
  c4: 120,
  c5: 120,
};

const DEFAULT_C5: Record<C5ElementKey, boolean> = {
  agente: false,
  acao: false,
  meio_modo: false,
  efeito: false,
  detalhamento: false,
};

const LINE_HEIGHT_PX = 28;
const TOTAL_LINES = 30;

export function EssayStudio({
  themes,
  referenceEssays,
  savedEssays: initialSavedEssays,
  aiEnabled,
}: {
  themes: EssayThemeRow[];
  referenceEssays: ReferenceEssayRow[];
  savedEssays: SavedEssayRow[];
  aiEnabled: boolean;
}) {
  const { patchEssays } = useWorkspace();
  const defaultTheme = themes[0] ?? null;

  const [leftTab, setLeftTab] = useState<"proposta" | "analise" | "historico">("proposta");
  const [selectedYear, setSelectedYear] = useState<string>(
    defaultTheme ? String(defaultTheme.year) : "custom",
  );
  const [customTheme, setCustomTheme] = useState("");
  const [essayId, setEssayId] = useState<string | null>(null);
  const [sheetTab, setSheetTab] = useState<"definitiva" | "rascunho">("definitiva");
  const [draftText, setDraftText] = useState("");
  const [finalText, setFinalText] = useState("");

  // Guided Self-Evaluation Slide-Over
  const [evalOpen, setEvalOpen] = useState(false);
  const [scores, setScores] =
    useState<Record<CompetencyKey, CompetencyLevelScore>>(DEFAULT_SCORES);
  const [c5Checklist, setC5Checklist] = useState<Record<C5ElementKey, boolean>>(DEFAULT_C5);
  const [selfNotes, setSelfNotes] = useState("");
  const [savingSelf, setSavingSelf] = useState(false);

  // Draft & optional AI state
  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gradingAi, setGradingAi] = useState(false);
  const [aiGrade, setAiGrade] = useState<GradeResult | null>(null);
  const [expandedRefId, setExpandedRefId] = useState<string | null>(null);

  const [savedEssays, setSavedEssays] = useState<SavedEssayRow[]>(initialSavedEssays);

  const activeThemeObj = useMemo(
    () => themes.find((t) => String(t.year) === selectedYear) ?? null,
    [themes, selectedYear],
  );

  const activeThemeTitle = useMemo(() => {
    if (selectedYear === "custom") return customTheme.trim() || "Tema livre";
    return activeThemeObj?.title ?? "Tema oficial do ENEM";
  }, [selectedYear, customTheme, activeThemeObj]);

  const activeExamYear = useMemo(() => {
    if (selectedYear === "custom") return null;
    const n = Number(selectedYear);
    return Number.isInteger(n) ? n : null;
  }, [selectedYear]);

  // Real-time local analysis (100% AI-free)
  const localMetrics = useMemo(() => analyzeEssayLocally(finalText), [finalText]);
  const lineCount = localMetrics.estimatedLines;
  const lineProgressPct = Math.min(100, Math.round((lineCount / TOTAL_LINES) * 100));

  const totalSelfScore =
    scores.c1 + scores.c2 + scores.c3 + scores.c4 + scores.c5;

  const handleSaveDraft = async () => {
    setSaving(true);
    setStatusNotice(null);
    setErrorMsg(null);
    try {
      const res = await saveEssayDraft({
        essayId,
        examYear: activeExamYear,
        themeTitle: activeThemeTitle,
        draftText,
        finalText,
        lineCount,
      });
      setEssayId(res.essayId);
      setStatusNotice("Rascunho salvo.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSelfEvaluation = async () => {
    if (finalText.trim().length < 20) {
      setErrorMsg("Escreva sua redação na aba Definitiva antes de autoavaliar.");
      return;
    }
    setSavingSelf(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await saveEssaySelfEvaluation({
        essayId,
        examYear: activeExamYear,
        themeTitle: activeThemeTitle,
        draftText,
        finalText,
        lineCount: Math.max(1, lineCount),
        scores,
        c5Checklist,
        notes: selfNotes,
      });
      const resolvedId = res.essayId ?? essayId ?? `self-${Date.now()}`;
      if (res.essayId) setEssayId(res.essayId);

      const newRow: SavedEssayRow = {
        id: resolvedId,
        exam_year: activeExamYear,
        theme_title: activeThemeTitle,
        draft_text: draftText,
        final_text: finalText,
        line_count: Math.max(1, lineCount),
        status: "graded",
        evaluation_mode: "self",
        total_score: res.totalScore,
        c1_score: scores.c1,
        c2_score: scores.c2,
        c3_score: scores.c3,
        c4_score: scores.c4,
        c5_score: scores.c5,
        ai_feedback_json: res.evaluation,
        created_at: new Date().toISOString(),
      };

      const nextList = [
        newRow,
        ...savedEssays.filter((item) => item.id !== resolvedId),
      ];
      setSavedEssays(nextList);
      patchEssays(nextList);
      setEvalOpen(false);
      setStatusNotice(`Autoavaliação salva: ${res.totalScore}/1000`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao salvar autoavaliação.",
      );
    } finally {
      setSavingSelf(false);
    }
  };

  const handleGradeAi = async () => {
    if (!aiEnabled || finalText.trim().length < 50) {
      setErrorMsg("Escreva pelo menos 50 caracteres na versão definitiva.");
      return;
    }
    setGradingAi(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      let targetId = essayId;
      if (!targetId) {
        const saved = await saveEssayDraft({
          essayId: null,
          examYear: activeExamYear,
          themeTitle: activeThemeTitle,
          draftText,
          finalText,
          lineCount,
        });
        targetId = saved.essayId;
        setEssayId(targetId);
      }

      const res = await fetch("/api/ai/grade-essay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ essayId: targetId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Falha na correção por IA.");
      setAiGrade(json.grade);
      setStatusNotice(`Correção IA: ${json.totalScore}/1000`);
      setLeftTab("analise");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao corrigir com IA.");
    } finally {
      setGradingAi(false);
    }
  };

  const toggleC5Element = (key: C5ElementKey) => {
    const next = { ...c5Checklist, [key]: !c5Checklist[key] };
    setC5Checklist(next);
    const count = C5_ELEMENTS.filter((el) => next[el.key]).length;
    setScores((prev) => ({
      ...prev,
      c5: (count * 40) as CompetencyLevelScore,
    }));
  };

  const loadSavedEssay = (row: SavedEssayRow) => {
    setEssayId(row.id);
    setDraftText(row.draft_text ?? "");
    setFinalText(row.final_text ?? "");
    if (row.exam_year) {
      setSelectedYear(String(row.exam_year));
    } else {
      setSelectedYear("custom");
      setCustomTheme(row.theme_title);
    }
    setStatusNotice(`Redação carregada (${row.line_count} linhas).`);
  };

  const activeText = sheetTab === "definitiva" ? finalText : draftText;
  const setActiveText = (val: string) => {
    setStatusNotice(null);
    if (sheetTab === "definitiva") setFinalText(val);
    else setDraftText(val);
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 h-full gap-4 min-h-0 overflow-hidden">
        {/* Left Column (~40% -> 5/12): Theme selector + 3 contained tabs */}
        <section className="lg:col-span-5 h-full flex flex-col min-h-0 gap-3 overflow-hidden">
          {/* Theme selector */}
          <div className="shrink-0 rounded-xl border border-border bg-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Tema da Redação
              </span>
              {activeThemeObj && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-secondary text-secondary-foreground">
                  ENEM {activeThemeObj.year} · {activeThemeObj.axis}
                </span>
              )}
            </div>

            <select
              aria-label="Selecionar tema"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full h-9 rounded-lg border border-input bg-background text-foreground px-3 text-xs"
            >
              {themes.map((t) => (
                <option key={t.id} value={String(t.year)}>
                  ENEM {t.year} — {t.title}
                </option>
              ))}
              <option value="custom">Tema livre personalizado</option>
            </select>

            {selectedYear === "custom" && (
              <Input
                value={customTheme}
                onChange={(e) => setCustomTheme(e.target.value)}
                placeholder="Digite o tema da sua redação..."
                className="h-9 text-xs"
              />
            )}
          </div>

          {/* 3 Internal Tabs */}
          <div className="flex-1 min-h-0 rounded-xl border border-border bg-card flex flex-col overflow-hidden">
            <div className="shrink-0 p-2 border-b border-border/70">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/70 p-1">
                {(
                  [
                    { id: "proposta", label: "Proposta" },
                    { id: "analise", label: "Análise" },
                    { id: "historico", label: "Histórico & 1000" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLeftTab(t.id)}
                    className={cn(
                      "h-7 rounded-md text-xs font-medium transition-colors cursor-pointer truncate px-2",
                      leftTab === t.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto folio-scroll p-4 space-y-4">
              {leftTab === "proposta" && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
                      Proposta Selecionada
                    </span>
                    <h2 className="font-heading text-base font-semibold text-foreground leading-snug">
                      {activeThemeTitle}
                    </h2>
                    {activeThemeObj && (
                      <p className="text-xs text-muted-foreground">
                        Eixo temático: <strong className="text-foreground">{activeThemeObj.axis}</strong> ·{" "}
                        {activeThemeObj.application_type === "regular"
                          ? "1ª Aplicação"
                          : activeThemeObj.application_type.toUpperCase()}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5 space-y-2 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-primary" />
                      Estrutura Dissertativo-Argumentativa
                    </p>
                    <ul className="space-y-1 list-disc pl-4">
                      <li>Introdução: contextualização, recorte temático e tese clara.</li>
                      <li>D1 e D2: argumentos distintos com repertório sociocultural produtivo.</li>
                      <li>Conclusão (C5): 5 elementos (Agente, Ação, Meio/Modo, Efeito, Detalhamento).</li>
                    </ul>
                  </div>
                </div>
              )}

              {leftTab === "analise" && (
                <div className="space-y-4">
                  {/* Line meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-muted-foreground">Extensão estimada</span>
                      <span
                        className={cn(
                          "font-semibold",
                          lineCount > TOTAL_LINES
                            ? "text-destructive"
                            : lineCount >= 24
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-foreground",
                        )}
                      >
                        {lineCount} / {TOTAL_LINES} linhas
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          "h-full transition-all duration-200",
                          lineCount > TOTAL_LINES ? "bg-destructive" : "bg-primary",
                        )}
                        style={{ width: `${lineProgressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Quick stats */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 text-center">
                      <div className="font-mono text-base font-semibold text-foreground">
                        {localMetrics.wordCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">Palavras</div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 text-center">
                      <div className="font-mono text-base font-semibold text-foreground">
                        {localMetrics.paragraphCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">Parágrafos</div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 text-center">
                      <div className="font-mono text-base font-semibold text-foreground">
                        {localMetrics.totalConnectivesCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">Conectivos C4</div>
                    </div>
                  </div>

                  {/* Detected C4 connectives */}
                  {localMetrics.totalConnectivesCount > 0 && (
                    <div className="space-y-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        Operadores argumentativos detectados
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {[
                          ...localMetrics.interParagraphConnectives,
                          ...localMetrics.intraParagraphConnectives,
                        ]
                          .slice(0, 12)
                          .map((conn, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-medium"
                            >
                              {conn}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Alerts */}
                  {localMetrics.alerts.length > 0 && (
                    <div className="space-y-1.5">
                      {localMetrics.alerts.map((alert, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{alert}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Optional AI Grade summary */}
                  {aiGrade && (
                    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2 text-xs">
                      <p className="font-mono text-[10px] uppercase text-primary font-semibold">
                        Resumo da Correção IA
                      </p>
                      <p className="text-foreground leading-relaxed">
                        {aiGrade.overall_summary}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {leftTab === "historico" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Suas Redações ({savedEssays.length})
                    </span>
                    {savedEssays.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Nenhuma redação salva ainda.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {savedEssays.map((row) => (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() => loadSavedEssay(row)}
                            className="w-full text-left rounded-xl border border-border bg-background/60 hover:border-primary/50 p-3 transition-colors cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-foreground truncate">
                                {row.theme_title}
                              </span>
                              {row.total_score !== null && (
                                <span className="font-mono text-xs font-semibold text-primary shrink-0">
                                  {row.total_score}/1000
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                              <span>{row.line_count} linhas</span>
                              <span>
                                {new Date(row.created_at).toLocaleDateString("pt-BR")}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {referenceEssays.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border/70">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-primary flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" />
                        Exemplos Nota 1000 ({referenceEssays.length})
                      </span>
                      <div className="space-y-2">
                        {referenceEssays.map((ref) => {
                          const expanded = expandedRefId === ref.id;
                          return (
                            <div
                              key={ref.id}
                              className="rounded-xl border border-border bg-background/60 p-3 space-y-2"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedRefId(expanded ? null : ref.id)
                                }
                                className="w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="text-xs font-medium text-foreground">
                                  ENEM {ref.year} · {ref.author_label}
                                </span>
                                <span className="font-mono text-[10px] text-primary">
                                  {expanded ? "Ocultar" : "Ler"}
                                </span>
                              </button>
                              {expanded && (
                                <div className="text-xs text-muted-foreground space-y-2 pt-2 border-t border-border/60 whitespace-pre-line leading-relaxed">
                                  {ref.essay_text}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right Column (~60% -> 7/12): Official 30-Line Ruled Sheet */}
        <section className="lg:col-span-7 h-full flex flex-col min-h-0 rounded-xl border border-border bg-card overflow-hidden">
          {/* Toolbar */}
          <div className="shrink-0 px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-card">
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg bg-muted/70 p-0.5">
                <button
                  type="button"
                  onClick={() => setSheetTab("definitiva")}
                  className={cn(
                    "h-7 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer",
                    sheetTab === "definitiva"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Definitiva
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab("rascunho")}
                  className={cn(
                    "h-7 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer",
                    sheetTab === "rascunho"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Rascunho
                </button>
              </div>
              <span className="font-mono text-xs text-muted-foreground hidden sm:inline">
                {lineCount}/{TOTAL_LINES} linhas
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={handleSaveDraft}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "Salvando..." : "Salvar"}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="default"
                onClick={() => setEvalOpen(true)}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Autoavaliar C1–C5</span>
              </Button>
              {aiEnabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={gradingAi}
                  onClick={handleGradeAi}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{gradingAi ? "Corrigindo..." : "Corrigir com IA"}</span>
                </Button>
              )}
            </div>
          </div>

          {(statusNotice || errorMsg) && (
            <div
              className={cn(
                "shrink-0 px-4 py-1.5 text-xs border-b border-border flex items-center gap-2",
                errorMsg
                  ? "bg-destructive/10 text-destructive"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
              )}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg ?? statusNotice}</span>
            </div>
          )}

          {/* 30-Line Ruled Sheet */}
          <div className="flex-1 min-h-0 overflow-y-auto folio-scroll bg-background/40">
            <div
              className="flex min-h-full"
              style={{ minHeight: `${TOTAL_LINES * LINE_HEIGHT_PX + 24}px` }}
            >
              {/* Line Numbers 1-30 */}
              <div
                aria-hidden="true"
                className="shrink-0 w-11 border-r border-border/70 bg-muted/25 py-3 select-none flex flex-col items-end pr-2.5 font-mono text-[11px] text-muted-foreground/70"
              >
                {Array.from({ length: TOTAL_LINES }, (_, i) => (
                  <div
                    key={i + 1}
                    style={{
                      height: `${LINE_HEIGHT_PX}px`,
                      lineHeight: `${LINE_HEIGHT_PX}px`,
                    }}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </div>
                ))}
              </div>

              {/* Ruled Textarea */}
              <div className="flex-1 min-w-0 relative py-3 px-4">
                <textarea
                  value={activeText}
                  onChange={(e) => setActiveText(e.target.value)}
                  placeholder={
                    sheetTab === "definitiva"
                      ? "Escreva aqui sua versão definitiva respeitando o limite de 30 linhas..."
                      : "Use esta folha para estruturar sua tese, repertórios e argumentos..."
                  }
                  spellCheck
                  className="w-full h-full min-h-[840px] resize-none bg-transparent border-0 outline-none text-[15px] text-foreground placeholder:text-muted-foreground/50 font-sans"
                  style={{
                    lineHeight: `${LINE_HEIGHT_PX}px`,
                    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${LINE_HEIGHT_PX - 1}px, color-mix(in oklch, var(--border) 60%, transparent) ${LINE_HEIGHT_PX - 1}px, color-mix(in oklch, var(--border) 60%, transparent) ${LINE_HEIGHT_PX}px)`,
                    backgroundAttachment: "local",
                  }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Guided C1-C5 Self-Evaluation Slide-Over Sheet */}
      <Sheet open={evalOpen} onOpenChange={setEvalOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl flex flex-col gap-0 p-0 overflow-hidden"
        >
          <SheetHeader className="shrink-0 border-b border-border px-5 py-4">
            <div className="flex items-center justify-between pr-8">
              <div>
                <SheetTitle>Autoavaliação Guiada (C1–C5)</SheetTitle>
                <SheetDescription>
                  Cartilha do Participante INEP 2025
                </SheetDescription>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-bold text-primary">
                  {totalSelfScore}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / 1000
                  </span>
                </div>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 min-h-0 overflow-y-auto folio-scroll p-5 space-y-5">
            {INEP_RUBRIC_COMPETENCIES.map((comp) => {
              const selectedScore = scores[comp.key];
              const levelObj = comp.levels.find((l) => l.score === selectedScore);

              return (
                <div
                  key={comp.key}
                  className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {comp.label} · {comp.shortTitle}
                    </span>
                    <span className="font-mono text-xs font-bold text-primary">
                      {selectedScore}
                    </span>
                  </div>

                  {/* Segmented 0 - 200 control */}
                  <div className="grid grid-cols-6 gap-1 rounded-lg bg-muted/70 p-1">
                    {LEVELS.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() =>
                          setScores((prev) => ({ ...prev, [comp.key]: lvl }))
                        }
                        className={cn(
                          "h-7 rounded-md font-mono text-xs font-medium transition-colors cursor-pointer",
                          selectedScore === lvl
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>

                  {/* 1-line objective summary from INEP 2025 */}
                  {levelObj && (
                    <p className="text-xs text-muted-foreground leading-snug line-clamp-2">
                      <strong className="text-foreground">{levelObj.title}:</strong>{" "}
                      {levelObj.summary}
                    </p>
                  )}

                  {/* 5 clickable pills for C5 elements */}
                  {comp.key === "c5" && (
                    <div className="pt-1.5 border-t border-border/60 space-y-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        5 Elementos da Proposta de Intervenção (40 pts cada)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {C5_ELEMENTS.map((el) => {
                          const active = c5Checklist[el.key];
                          return (
                            <button
                              key={el.key}
                              type="button"
                              onClick={() => toggleC5Element(el.key)}
                              className={cn(
                                "h-7 px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer",
                                active
                                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {active && <Check className="w-3 h-3" />}
                              <span>{el.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="space-y-1.5">
              <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Observações pessoais (opcional)
              </label>
              <Textarea
                value={selfNotes}
                onChange={(e) => setSelfNotes(e.target.value)}
                rows={2}
                placeholder="Pontos para melhorar na próxima redação..."
                className="text-xs"
              />
            </div>
          </div>

          <SheetFooter className="shrink-0 border-t border-border px-5 py-3 flex-row items-center justify-between gap-2 bg-card">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setEvalOpen(false)}
            >
              Fechar
            </Button>
            <Button
              type="button"
              variant="default"
              size="md"
              disabled={savingSelf}
              onClick={handleSaveSelfEvaluation}
            >
              {savingSelf ? "Salvando..." : `Salvar Avaliação (${totalSelfScore}/1000)`}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
