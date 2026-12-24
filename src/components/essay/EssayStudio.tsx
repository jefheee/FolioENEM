"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Save,
  Sparkles,
  XCircle,
} from "lucide-react";
import { saveEssayDraft, saveEssaySelfEvaluation } from "@/app/actions/essay";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

function isLocalSelfEvaluation(
  data: GradeResult | LocalSelfEvaluationResult | null | undefined,
): data is LocalSelfEvaluationResult {
  return Boolean(data && typeof data === "object" && "source" in data && data.source === "self");
}

function isAiGradeResult(
  data: GradeResult | LocalSelfEvaluationResult | null | undefined,
): data is GradeResult {
  return Boolean(data && typeof data === "object" && "c1" in data && "risk_alert" in data);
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
  const router = useRouter();
  const defaultTheme = themes[0] ?? null;

  const [mainTab, setMainTab] = useState<string>("escrever");
  const [selectedYear, setSelectedYear] = useState<string>(
    defaultTheme ? String(defaultTheme.year) : "custom",
  );
  const [customTheme, setCustomTheme] = useState("");
  const [essayId, setEssayId] = useState<string | null>(null);
  const [sheetTab, setSheetTab] = useState<"rascunho" | "definitiva">("definitiva");
  const [draftText, setDraftText] = useState("");
  const [finalText, setFinalText] = useState("");

  // Guided Self-Evaluation (100% AI-free)
  const [scores, setScores] = useState<Record<CompetencyKey, CompetencyLevelScore>>(DEFAULT_SCORES);
  const [c5Checklist, setC5Checklist] = useState<Record<C5ElementKey, boolean>>(DEFAULT_C5);
  const [selfNotes, setSelfNotes] = useState("");
  const [savingSelf, setSavingSelf] = useState(false);
  const [selfSavedBanner, setSelfSavedBanner] = useState<string | null>(null);
  const [selfResult, setSelfResult] = useState<LocalSelfEvaluationResult | null>(null);

  // Draft & optional AI state
  const [saving, setSaving] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [gradeData, setGradeData] = useState<{
    totalScore: number;
    grade: GradeResult;
  } | null>(null);

  const [savedEssays, setSavedEssays] = useState<SavedEssayRow[]>(initialSavedEssays);

  const activeThemeTitle = useMemo(() => {
    if (selectedYear === "custom") return customTheme.trim() || "Tema livre";
    const found = themes.find((t) => String(t.year) === selectedYear);
    return found?.title ?? "Tema oficial do ENEM";
  }, [selectedYear, customTheme, themes]);

  const activeExamYear = useMemo(() => {
    if (selectedYear === "custom") return null;
    const n = Number(selectedYear);
    return Number.isInteger(n) ? n : null;
  }, [selectedYear]);

  // Real-time local analysis (100% AI-free)
  const localMetrics = useMemo(() => analyzeEssayLocally(finalText), [finalText]);
  const lineCount = localMetrics.estimatedLines;
  const lineProgressPct = Math.min(100, Math.round((lineCount / 30) * 100));

  const totalSelfScore =
    scores.c1 + scores.c2 + scores.c3 + scores.c4 + scores.c5;
  const c5CheckedCount = C5_ELEMENTS.filter((el) => c5Checklist[el.key]).length;
  const suggestedC5Score = (c5CheckedCount * 40) as CompetencyLevelScore;

  const handleSaveDraft = async () => {
    setSaving(true);
    setDraftSaved(false);
    setError(null);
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
      setDraftSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar rascunho.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSelfEvaluation = async () => {
    if (finalText.trim().length < 20) {
      setError(
        "Escreva sua redação na aba Versão Definitiva antes de salvar a autoavaliação.",
      );
      return;
    }
    setSavingSelf(true);
    setSelfSavedBanner(null);
    setError(null);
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
      if (res.essayId) setEssayId(res.essayId);
      setSelfResult(res.evaluation);
      setSelfSavedBanner(
        `Autoavaliação salva com ${res.totalScore}/1000 pontos no seu histórico!`,
      );

      // Update local savedEssays list immediately
      const resolvedId = res.essayId ?? essayId ?? `self-${Date.now()}`;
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
      setSavedEssays((prev) => [
        newRow,
        ...prev.filter((item) => item.id !== resolvedId),
      ]);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar autoavaliação.",
      );
    } finally {
      setSavingSelf(false);
    }
  };

  const handleGradeWithAi = async () => {
    if (finalText.trim().length < 20) {
      setError(
        "Escreva sua redação na aba Versão Definitiva antes de enviar para correção.",
      );
      return;
    }
    setGrading(true);
    setError(null);
    setAiNotice(null);
    try {
      const res = await fetch("/api/ai/grade-essay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          essayId: essayId ?? undefined,
          examYear: activeExamYear,
          themeTitle: activeThemeTitle,
          text: finalText,
          lineCount: Math.max(1, lineCount),
        }),
      });
      const json = await res.json();
      if (json.aiAvailable === false) {
        setAiNotice(
          json.message ??
            "Corretor IA opcional não configurado neste ambiente. Utilize a Autoavaliação Guiada pela Cartilha INEP 2025 abaixo.",
        );
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Erro na correção.");
      setEssayId(json.essayId);
      setGradeData({ totalScore: json.totalScore, grade: json.grade });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao corrigir redação.");
    } finally {
      setGrading(false);
    }
  };

  const handleLoadSavedEssay = (e: SavedEssayRow) => {
    setEssayId(e.id);
    setDraftText(e.draft_text);
    setFinalText(e.final_text);
    if (e.exam_year && themes.some((t) => t.year === e.exam_year)) {
      setSelectedYear(String(e.exam_year));
    } else {
      setSelectedYear("custom");
      setCustomTheme(e.theme_title);
    }
    if (isLocalSelfEvaluation(e.ai_feedback_json)) {
      setSelfResult(e.ai_feedback_json);
      setScores(e.ai_feedback_json.scores);
      setC5Checklist(e.ai_feedback_json.c5Checklist);
      setSelfNotes(e.ai_feedback_json.notes ?? "");
      setGradeData(null);
    } else if (isAiGradeResult(e.ai_feedback_json)) {
      setGradeData({
        totalScore: e.total_score ?? 0,
        grade: e.ai_feedback_json,
      });
      setSelfResult(null);
    }
    setMainTab("escrever");
  };

  return (
    <Tabs value={mainTab} onValueChange={setMainTab} className="space-y-6">
      <TabsList className="flex-wrap h-auto">
        <TabsTrigger value="escrever">Escrever &amp; Autoavaliar (INEP 2025)</TabsTrigger>
        <TabsTrigger value="historico">Minhas Redações ({savedEssays.length})</TabsTrigger>
        <TabsTrigger value="nota1000">
          Biblioteca Nota 1000 ({referenceEssays.length})
        </TabsTrigger>
      </TabsList>

      <TabsContent value="escrever" className="space-y-6">
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Theme + Real-Time Local Analyzer */}
          <div className="lg:col-span-4 space-y-4">
            <div className="border border-border rounded-lg p-5 bg-card space-y-4">
              <div className="space-y-1.5">
                <label className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Proposta de Redação
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background text-foreground px-3 text-xs"
                >
                  {themes.map((t) => (
                    <option key={t.id} value={String(t.year)}>
                      ENEM {t.year} — {t.title}
                    </option>
                  ))}
                  <option value="custom">Tema customizado...</option>
                </select>
              </div>

              {selectedYear === "custom" && (
                <Input
                  value={customTheme}
                  onChange={(e) => setCustomTheme(e.target.value)}
                  placeholder="Digite o recorte temático completo..."
                />
              )}

              <div className="border-t border-border pt-3 space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-primary">
                  Tema Selecionado
                </p>
                <h2 className="font-serif text-lg font-medium leading-snug text-foreground">
                  {activeThemeTitle}
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Desenvolva um texto dissertativo-argumentativo em modalidade escrita
                  formal da língua portuguesa sobre o tema acima, apresentando proposta de
                  intervenção que respeite os direitos humanos.
                </p>
              </div>
            </div>

            {/* Real-time Local Analyzer (100% AI-free) */}
            <div className="border border-border rounded-lg p-5 bg-card space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-primary font-semibold">
                  Análise Local em Tempo Real
                </p>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground border border-border">
                  Sem IA
                </span>
              </div>

              {/* 7–30 lines gauge */}
              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-muted-foreground">Linhas estimadas (7–30):</span>
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      localMetrics.lengthStatus === "excedida"
                        ? "text-destructive"
                        : localMetrics.lengthStatus === "insuficiente"
                          ? "text-amber-800 dark:text-amber-300"
                          : localMetrics.lengthStatus === "curta"
                            ? "text-primary"
                            : "text-emerald-700 dark:text-emerald-400",
                    )}
                  >
                    {lineCount} / 30
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden border border-border">
                  <div
                    className={cn(
                      "h-full transition-all",
                      localMetrics.lengthStatus === "excedida"
                        ? "bg-destructive"
                        : localMetrics.lengthStatus === "insuficiente"
                          ? "bg-amber-600 dark:bg-amber-400"
                          : localMetrics.lengthStatus === "adequada"
                            ? "bg-emerald-600 dark:bg-emerald-400"
                            : "bg-primary",
                    )}
                    style={{ width: `${lineProgressPct}%` }}
                  />
                </div>
              </div>

              {/* Counts grid */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded border border-border bg-background/60 p-2">
                  <div className="font-mono text-base font-semibold tabular-nums text-foreground">
                    {localMetrics.wordCount}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">palavras</div>
                </div>
                <div className="rounded border border-border bg-background/60 p-2">
                  <div className="font-mono text-base font-semibold tabular-nums text-foreground">
                    {localMetrics.paragraphCount}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">parágrafos</div>
                </div>
                <div className="rounded border border-border bg-background/60 p-2">
                  <div className="font-mono text-base font-semibold tabular-nums text-foreground">
                    {localMetrics.charCount}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">caracteres</div>
                </div>
              </div>

              {/* Connectives C4 chips */}
              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Operadores C4 · Interparágrafos ({localMetrics.interParagraphConnectives.length})
                  </span>
                </div>
                {localMetrics.interParagraphConnectives.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {localMetrics.interParagraphConnectives.map((c) => (
                      <span
                        key={c}
                        className="font-mono text-[11px] px-2 py-0.5 rounded-full border border-primary/40 bg-primary/15 text-foreground"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Nenhum operador interparágrafo detectado na abertura dos parágrafos ainda.
                  </p>
                )}

                <div className="pt-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Conectivos Intraparágrafos ({localMetrics.intraParagraphConnectives.length})
                  </span>
                </div>
                {localMetrics.intraParagraphConnectives.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {localMetrics.intraParagraphConnectives.slice(0, 14).map((c) => (
                      <span
                        key={c}
                        className="font-mono text-[11px] px-2 py-0.5 rounded-full border border-border bg-secondary text-secondary-foreground"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Use operadores como “visto que”, “entretanto”, “por conseguinte”, “a fim de”.
                  </p>
                )}
              </div>

              {/* Alerts */}
              {localMetrics.alerts.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Alertas da Folha Oficial
                  </p>
                  <ul className="space-y-1.5">
                    {localMetrics.alerts.map((alert, i) => (
                      <li
                        key={i}
                        className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1.5"
                      >
                        {alert}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Right: 30-line Ruled Sheet */}
          <div className="lg:col-span-8 border border-border rounded-lg p-5 bg-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSheetTab("definitiva")}
                  className={cn(
                    "px-3 py-1 rounded text-xs font-medium border transition-colors",
                    sheetTab === "definitiva"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Versão Definitiva
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab("rascunho")}
                  className={cn(
                    "px-3 py-1 rounded text-xs font-medium border transition-colors",
                    sheetTab === "rascunho"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Rascunho
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSaveDraft}
                  disabled={saving}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  {saving ? "Salvando..." : draftSaved ? "Rascunho salvo" : "Salvar rascunho"}
                </Button>

                {aiEnabled ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleGradeWithAi}
                    disabled={grading}
                  >
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    {grading ? "Corrigindo (Gemini)..." : "Corrigir com IA (Gemini)"}
                  </Button>
                ) : (
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded border border-border bg-secondary text-muted-foreground">
                    Corretor IA opcional (ative via GEMINI_API_KEY)
                  </span>
                )}
              </div>
            </div>

            {error && (
              <p className="text-xs text-destructive border border-destructive/40 bg-destructive/10 rounded p-2.5">
                {error}
              </p>
            )}

            {aiNotice && (
              <p className="text-xs text-muted-foreground border border-border bg-secondary/40 rounded p-2.5">
                {aiNotice}
              </p>
            )}

            <Textarea
              value={sheetTab === "definitiva" ? finalText : draftText}
              onChange={(e) => {
                setDraftSaved(false);
                if (sheetTab === "definitiva") setFinalText(e.target.value);
                else setDraftText(e.target.value);
              }}
              rows={18}
              placeholder={
                sheetTab === "definitiva"
                  ? "Redija aqui a versão definitiva (entre 8 e 30 linhas, dividindo em parágrafos com Enter)..."
                  : "Espaço livre para rascunho e projeto de texto..."
              }
              className="essay-ruled-sheet font-serif text-[15px] min-h-[480px] resize-y bg-background p-4 text-foreground"
            />
          </div>
        </div>

        {/* Guided Self-Evaluation Section (ALWAYS AVAILABLE · 100% AI-FREE) */}
        <section className="border border-primary/40 rounded-lg p-5 sm:p-6 bg-card space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-primary font-semibold">
                <ClipboardCheck className="w-3.5 h-3.5" />
                Autoavaliação Guiada · Rubrica Oficial INEP 2025 (100% Sem IA)
              </div>
              <h3 className="font-serif text-2xl font-medium text-foreground">
                Avalie sua Redação por Competência (C1–C5)
              </h3>
              <p className="text-xs text-muted-foreground">
                Selecione o nível oficial da Cartilha INEP 2025 em cada competência e salve
                para acompanhar sua evolução no Painel.
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <div className="font-mono text-[11px] uppercase text-muted-foreground">
                Nota da Autoavaliação
              </div>
              <div className="font-mono text-3xl font-semibold text-primary tabular-nums">
                {totalSelfScore} / 1000
              </div>
            </div>
          </div>

          {/* C1-C5 Interactive Rubric Selectors */}
          <div className="grid md:grid-cols-2 xl:grid-cols-5 gap-4">
            {INEP_RUBRIC_COMPETENCIES.map((comp) => {
              const currentScore = scores[comp.key];
              const activeLevel =
                comp.levels.find((l) => l.score === currentScore) ?? comp.levels[0];

              return (
                <div
                  key={comp.key}
                  className="border border-border rounded-md p-4 bg-background/60 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {comp.key.toUpperCase()} · {comp.shortTitle}
                      </span>
                      <span className="font-mono text-sm font-semibold text-primary tabular-nums">
                        {currentScore}
                      </span>
                    </div>

                    <div className="grid grid-cols-6 gap-1">
                      {LEVELS.map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            setScores((prev) => ({ ...prev, [comp.key]: lvl }))
                          }
                          className={cn(
                            "py-1.5 rounded border font-mono text-[11px] font-medium transition-colors",
                            currentScore === lvl
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>

                    <div className="rounded border border-border/70 bg-secondary/40 p-2.5 space-y-1">
                      <div className="text-xs font-medium text-foreground">
                        {activeLevel.title}
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {activeLevel.summary}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* C5 5-Elements Interactive Checklist */}
          <div className="border border-border rounded-md p-4 bg-background/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-foreground font-semibold">
                  Checklist C5 — 5 Elementos da Proposta de Intervenção ({c5CheckedCount}/5)
                </p>
                <p className="text-xs text-muted-foreground">
                  Referência INEP: cada elemento válido equivale a 40 pontos ({suggestedC5Score}{" "}
                  pts sugeridos para C5).
                </p>
              </div>
              {scores.c5 !== suggestedC5Score && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setScores((prev) => ({ ...prev, c5: suggestedC5Score }))
                  }
                >
                  Aplicar coerência ({suggestedC5Score} pts na C5)
                </Button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {C5_ELEMENTS.map((el) => {
                const checked = c5Checklist[el.key];
                return (
                  <button
                    key={el.key}
                    type="button"
                    onClick={() =>
                      setC5Checklist((prev) => ({ ...prev, [el.key]: !prev[el.key] }))
                    }
                    className={cn(
                      "text-left border rounded-md p-3 transition space-y-1",
                      checked
                        ? "border-emerald-600/60 dark:border-emerald-500/60 bg-emerald-500/10"
                        : "border-border bg-card hover:border-muted-foreground/50",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-foreground">
                        {el.label}
                      </span>
                      {checked ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-border shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {el.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Personal improvement notes + Save */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Anotações pessoais de melhoria (para sua próxima redação)
              </label>
              <Textarea
                rows={3}
                value={selfNotes}
                onChange={(e) => setSelfNotes(e.target.value)}
                placeholder="Ex.: Preciso detalhar melhor o agente na C5 e evitar repetir 'desse modo' na C4..."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={handleSaveSelfEvaluation}
                  disabled={savingSelf}
                >
                  <Check className="w-4 h-4 mr-1.5" />
                  {savingSelf ? "Salvando autoavaliação..." : "Salvar Autoavaliação"}
                </Button>
                {selfSavedBanner && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {selfSavedBanner}
                  </span>
                )}
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                Alimenta o gráfico de evolução e alertas C1–C5 do Painel
              </span>
            </div>
          </div>

          {selfResult && (
            <div className="border-t border-border pt-4 space-y-3 text-xs">
              <p className="text-sm text-foreground">{selfResult.summary}</p>
              <div className="grid md:grid-cols-2 gap-3">
                {selfResult.strengths.length > 0 && (
                  <div className="rounded-md border border-emerald-600/35 bg-emerald-500/10 p-3 space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-800 dark:text-emerald-300 font-semibold">
                      Pontos Fortes
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-foreground/90">
                      {selfResult.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {selfResult.improvements.length > 0 && (
                  <div className="rounded-md border border-amber-500/35 bg-amber-500/10 p-3 space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-amber-900 dark:text-amber-300 font-semibold">
                      Próximos Ganhos Prioritários
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-foreground/90">
                      {selfResult.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Optional AI Grading Result */}
        {gradeData && (
          <section className="border border-border rounded-lg p-6 bg-card space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  Laudo Calibrado via Gemini · Cartilha INEP 2025
                </p>
                <h3 className="font-serif text-2xl font-medium text-foreground">
                  Resultado da Banca IA
                </h3>
              </div>
              <div className="text-right">
                <div className="font-mono text-3xl font-semibold text-primary tabular-nums">
                  {gradeData.totalScore} / 1000
                </div>
              </div>
            </div>

            {gradeData.grade.risk_alert.has_risk && (
              <div className="border border-amber-500/50 bg-amber-500/10 rounded-md p-4 space-y-1">
                <div className="flex items-center gap-2 text-sm font-medium text-amber-900 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  Alerta de Risco: {gradeData.grade.risk_alert.reason}
                </div>
                <p className="text-xs text-muted-foreground">
                  {gradeData.grade.risk_alert.evidence}
                </p>
              </div>
            )}

            <div className="grid sm:grid-cols-5 gap-3">
              {(
                [
                  { key: "c1", label: "C1 · Norma", data: gradeData.grade.c1 },
                  { key: "c2", label: "C2 · Tema/Rep.", data: gradeData.grade.c2 },
                  { key: "c3", label: "C3 · Projeto", data: gradeData.grade.c3 },
                  { key: "c4", label: "C4 · Coesão", data: gradeData.grade.c4 },
                  { key: "c5", label: "C5 · Proposta", data: gradeData.grade.c5 },
                ] as const
              ).map((comp) => (
                <div
                  key={comp.key}
                  className="border border-border rounded-md p-3 bg-background/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {comp.label}
                    </span>
                    <span className="font-mono text-base font-semibold text-primary">
                      {comp.data.score}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {comp.data.justification}
                  </p>
                </div>
              ))}
            </div>

            <div className="border border-border rounded-md p-4 bg-background/60 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Checklist C5 — 5 Elementos da Proposta de Intervenção
              </p>
              <div className="flex flex-wrap gap-2.5 text-xs">
                {(
                  [
                    { k: "agente", label: "Agente" },
                    { k: "acao", label: "Ação" },
                    { k: "meio_modo", label: "Meio / Modo" },
                    { k: "efeito", label: "Efeito" },
                    { k: "detalhamento", label: "Detalhamento" },
                  ] as const
                ).map((el) => {
                  const ok = gradeData.grade.c5.elements[el.k];
                  return (
                    <span
                      key={el.k}
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-1 rounded border",
                        ok
                          ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                          : "border-destructive/40 bg-destructive/10 text-destructive",
                      )}
                    >
                      {ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {el.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {gradeData.grade.highlights.length > 0 && (
              <div className="space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Trechos Destacados &amp; Sugestões de Reescrita
                </p>
                <div className="grid md:grid-cols-2 gap-3">
                  {gradeData.grade.highlights.map((h, i) => (
                    <div
                      key={i}
                      className="border border-border rounded-md p-3.5 bg-background/60 space-y-2 text-xs"
                    >
                      <div className="font-mono text-[10px] text-primary">
                        {h.competence}
                      </div>
                      <p className="italic text-muted-foreground">“{h.excerpt}”</p>
                      <p className="text-foreground">
                        <strong>Problema:</strong> {h.issue}
                      </p>
                      <p className="text-emerald-800 dark:text-emerald-300">
                        <strong>Reescrita sugerida:</strong> {h.rewrite_suggestion}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-border pt-4 text-sm space-y-2 text-foreground">
              <p>{gradeData.grade.overall_summary}</p>
              {gradeData.grade.priority_next_steps.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                  {gradeData.grade.priority_next_steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </TabsContent>

      <TabsContent value="historico" className="space-y-3">
        {savedEssays.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8">
            Você ainda não salvou ou avaliou nenhuma redação.
          </p>
        ) : (
          savedEssays.map((e) => (
            <div
              key={e.id}
              className="border border-border rounded-lg p-4 bg-card flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-sm text-foreground">
                    {e.theme_title}
                  </span>
                  {e.status === "graded" && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border">
                      {e.evaluation_mode === "self" ? "Autoavaliação" : "Banca IA"}
                    </span>
                  )}
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  {new Date(e.created_at).toLocaleDateString("pt-BR")} · {e.line_count} linhas ·{" "}
                  {e.status === "graded" ? "Avaliada" : "Rascunho"}
                  {e.c1_score !== null &&
                    ` · C1:${e.c1_score} C2:${e.c2_score ?? "-"} C3:${e.c3_score ?? "-"} C4:${e.c4_score ?? "-"} C5:${e.c5_score ?? "-"}`}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {e.total_score !== null && (
                  <span className="font-mono text-lg font-semibold text-primary tabular-nums">
                    {e.total_score} pts
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleLoadSavedEssay(e)}
                >
                  Carregar no editor
                </Button>
              </div>
            </div>
          ))
        )}
      </TabsContent>

      <TabsContent value="nota1000" className="space-y-4">
        <div className="grid gap-5">
          {referenceEssays.map((ref) => (
            <article
              key={ref.id}
              className="border border-border rounded-lg p-6 bg-card space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <span className="font-mono text-xs text-primary">
                    ENEM {ref.year} · Nota 1000
                  </span>
                  <h3 className="font-serif text-xl font-medium text-foreground">
                    {ref.theme_title}
                  </h3>
                  <p className="text-xs text-muted-foreground">{ref.author_label}</p>
                </div>
                <BookOpen className="w-4 h-4 text-muted-foreground" />
              </div>

              <div className="font-serif text-[15px] leading-relaxed whitespace-pre-line text-foreground/95">
                {ref.essay_text}
              </div>

              {ref.commentary_md && (
                <div className="border-t border-border pt-4 text-xs text-muted-foreground whitespace-pre-line leading-relaxed">
                  <strong className="text-foreground block mb-1">
                    Análise por Competência:
                  </strong>
                  {ref.commentary_md}
                </div>
              )}
            </article>
          ))}
        </div>
      </TabsContent>
    </Tabs>
  );
}
