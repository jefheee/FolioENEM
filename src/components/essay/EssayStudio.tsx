"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileText,
  History,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
} from "lucide-react";
import {
  saveEssayDraft,
  saveEssayManualAdjustment,
} from "@/app/actions/essay";
import { useWorkspace } from "@/lib/store/workspace-store";
import {
  analyzeEssayLocally,
  C5_ELEMENTS,
  INEP_RUBRIC_COMPETENCIES,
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
  theme_axis?: string;
  source_type?: "oficial" | "inedito";
  supporting_texts_json?: Array<
    | string
    | {
        label?: string;
        title?: string;
        body?: string;
        citation?: string;
        image?: string;
      }
  >;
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
  origin?: string | null;
  source_image_path?: string | null;
  ocr_raw_text?: string | null;
  grader_engine?: string | null;
  total_score: number | null;
  c1_score: number | null;
  c2_score: number | null;
  c3_score: number | null;
  c4_score: number | null;
  c5_score: number | null;
  ai_feedback_json:
    | GradeResult
    | LocalSelfEvaluationResult
    | Record<string, unknown>
    | null;
  created_at: string;
}

export interface GradeResult {
  risk_alert: { has_risk: boolean; reason: string; evidence: string };
  c1: { score: number; justification: string; recurring_errors?: string[] };
  c2: { score: number; justification: string; repertoire_evaluation?: string };
  c3: { score: number; justification: string; project_strengths_and_gaps?: string };
  c4: { score: number; justification: string; cohesion_notes?: string };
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
  repeatedConnectives?: Array<{ term: string; count: number }>;
}

const LEVELS: CompetencyLevelScore[] = [0, 40, 80, 120, 160, 200];
const LINE_HEIGHT_PX = 28;
const TOTAL_LINES = 30;
const TIMER_DEFAULT_SECONDS = 60 * 60;

const CONNECTIVES_BANK = [
  {
    group: "Abertura / D1",
    items: ["Em primeiro plano,", "Sob essa ótica,", "A princípio,", "Inicialmente,"],
  },
  {
    group: "Continuação / D2",
    items: ["Ademais,", "Outrossim,", "Além disso,", "Somado a isso,", "Nesse mesmo viés,"],
  },
  {
    group: "Oposição / Ressalva",
    items: ["Entretanto,", "Todavia,", "Contudo,", "No entanto,", "Embora"],
  },
  {
    group: "Causa / Consequência",
    items: ["Visto que", "Uma vez que", "Em virtude de", "Por conseguinte,", "Consequentemente,"],
  },
  {
    group: "Conclusão / C5",
    items: ["Portanto,", "Logo,", "Dessa forma,", "Diante dos fatos supracitados,"],
  },
];

const REPERTOIRE_WILDCARDS = [
  {
    axis: "Estado, Direitos & Cidadania",
    items: [
      "Constituição Federal de 1988 (Art. 5º e Art. 6º — direitos e garantias fundamentais).",
      "Hannah Arendt — 'banalidade do mal' e invisibilidade social na modernidade.",
      "Gilberto Dimenstein — 'Cidadão de Papel' (leis existem no papel, mas falham na prática).",
    ],
  },
  {
    axis: "Tecnologia, Mídia & Trabalho",
    items: [
      "Byung-Chul Han — 'Sociedade do Cansaço' e hiperconectividade/exaustão digital.",
      "Zygmunt Bauman — 'Modernidade Líquida' e fragilidade dos vínculos humanos.",
      "Shoshana Zuboff — capitalismo de vigilância e manipulação algorítmica.",
    ],
  },
  {
    axis: "Educação, Cultura & Meio Ambiente",
    items: [
      "Paulo Freire — educação como prática libertadora e consciência crítica.",
      "Ailton Krenak — 'Ideias para adiar o fim do mundo' e relação sustentável com a natureza.",
      "Agenda 2030 da ONU (ODS) — metas globais de desenvolvimento sustentável e inclusão.",
    ],
  },
];

function formatReferenceEssayParagraphs(text: string): string[] {
  const rawParagraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const p of rawParagraphs) {
    if (p.length <= 650) {
      result.push(p);
      continue;
    }
    const sentences = p.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ“"])/);
    let current = "";
    for (const s of sentences) {
      if (current && current.length + s.length > 460) {
        result.push(current.trim());
        current = s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
    if (current.trim()) result.push(current.trim());
  }
  return result;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function EssayStudio({
  themes,
  referenceEssays,
  savedEssays: initialSavedEssays,
}: {
  themes: EssayThemeRow[];
  referenceEssays: ReferenceEssayRow[];
  savedEssays: SavedEssayRow[];
  aiEnabled?: boolean;
}) {
  const { data, patchEssays, patchWritingProfile } = useWorkspace();
  const defaultTheme = themes[0] ?? null;

  const [selectedThemeKey, setSelectedThemeKey] = useState<string>(
    defaultTheme ? defaultTheme.id : "custom",
  );
  const [customTheme, setCustomTheme] = useState("");
  const [essayId, setEssayId] = useState<string | null>(null);
  const [sheetTab, setSheetTab] = useState<"definitiva" | "rascunho">("definitiva");
  const [draftText, setDraftText] = useState("");
  const [finalText, setFinalText] = useState("");

  // Optional 60-min timer
  const [timerSeconds, setTimerSeconds] = useState(TIMER_DEFAULT_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);

  // Drawers
  const [proposalOpen, setProposalOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [expandedRefId, setExpandedRefId] = useState<string | null>(
    referenceEssays[0]?.id ?? null,
  );

  // Grading & Manual Adjustment
  const [saving, setSaving] = useState(false);
  const [grading, setGrading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [gradeEngine, setGradeEngine] = useState<"gemini" | "local" | "manual" | null>(
    null,
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [manualScores, setManualScores] = useState<
    Record<CompetencyKey, CompetencyLevelScore>
  >({ c1: 120, c2: 120, c3: 120, c4: 120, c5: 120 });
  const [manualNotes, setManualNotes] = useState("");
  const [savingManual, setSavingManual] = useState(false);

  const [savedEssays, setSavedEssays] = useState<SavedEssayRow[]>(initialSavedEssays);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const inéditosThemes = useMemo(
    () => themes.filter((t) => t.source_type === "inedito"),
    [themes],
  );
  const oficialThemes = useMemo(
    () => themes.filter((t) => t.source_type !== "inedito"),
    [themes],
  );

  const activeThemeObj = useMemo(
    () => themes.find((t) => t.id === selectedThemeKey) ?? null,
    [themes, selectedThemeKey],
  );

  const activeThemeTitle = useMemo(() => {
    if (selectedThemeKey === "custom") return customTheme.trim() || "Tema livre";
    return activeThemeObj?.title ?? "Tema oficial do ENEM";
  }, [selectedThemeKey, customTheme, activeThemeObj]);

  const activeExamYear = useMemo(() => {
    if (selectedThemeKey === "custom") return null;
    return activeThemeObj?.year ?? null;
  }, [selectedThemeKey, activeThemeObj]);

  const activeSupportingTexts = useMemo(() => {
    if (!activeThemeObj?.supporting_texts_json) return [];
    return activeThemeObj.supporting_texts_json.map((st) =>
      typeof st === "string" ? st : st.body ?? st.title ?? "",
    ).filter(Boolean);
  }, [activeThemeObj]);

  const currentText = sheetTab === "definitiva" ? finalText : draftText;
  const localMetrics = useMemo(() => analyzeEssayLocally(finalText), [finalText]);
  const lineCount = localMetrics.estimatedLines;
  const displayWordCount = useMemo(() => {
    const trimmed = currentText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [currentText]);

  const handleRandomTheme = () => {
    if (themes.length === 0) return;
    const pool = themes.filter((t) => t.id !== selectedThemeKey);
    const pick =
      (pool.length > 0 ? pool : themes)[
        Math.floor(Math.random() * (pool.length > 0 ? pool.length : themes.length))
      ];
    setSelectedThemeKey(pick.id);
    setStatusNotice(`Tema sorteado: ${pick.title}`);
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await saveEssayDraft({
        essayId,
        examYear: activeExamYear,
        themeTitle: activeThemeTitle,
        draftText,
        finalText,
        lineCount,
        origin: "studio",
      });
      setEssayId(res.essayId);
      setStatusNotice("Rascunho salvo.");

      const updated: SavedEssayRow = {
        id: res.essayId,
        exam_year: activeExamYear,
        theme_title: activeThemeTitle,
        draft_text: draftText,
        final_text: finalText,
        line_count: lineCount,
        status: "draft",
        origin: "studio",
        total_score: null,
        c1_score: null,
        c2_score: null,
        c3_score: null,
        c4_score: null,
        c5_score: null,
        ai_feedback_json: null,
        created_at: new Date().toISOString(),
      };
      const nextList = [updated, ...savedEssays.filter((e) => e.id !== res.essayId)];
      setSavedEssays(nextList);
      patchEssays(nextList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const handleGradeEssay = async () => {
    setGrading(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch("/api/ai/grade-essay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          essayId,
          examYear: activeExamYear,
          themeTitle: activeThemeTitle,
          text: finalText,
          lineCount: Math.max(1, lineCount),
          supportingTexts: activeSupportingTexts,
          origin: "studio",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error ?? "Erro ao avaliar redação.");
      }

      const returnedGrade = json.grade as GradeResult;
      const engine = (json.engine as "gemini" | "local") ?? "local";
      setEssayId(json.essayId);
      setGradeResult(returnedGrade);
      setGradeEngine(engine);
      setManualScores({
        c1: returnedGrade.c1.score as CompetencyLevelScore,
        c2: returnedGrade.c2.score as CompetencyLevelScore,
        c3: returnedGrade.c3.score as CompetencyLevelScore,
        c4: returnedGrade.c4.score as CompetencyLevelScore,
        c5: returnedGrade.c5.score as CompetencyLevelScore,
      });

      const updated: SavedEssayRow = {
        id: json.essayId,
        exam_year: activeExamYear,
        theme_title: activeThemeTitle,
        draft_text: draftText,
        final_text: finalText,
        line_count: Math.max(1, lineCount),
        status: "graded",
        origin: "studio",
        grader_engine: engine,
        evaluation_mode: engine === "gemini" ? "ai" : "auto_local",
        total_score: json.totalScore,
        c1_score: returnedGrade.c1.score,
        c2_score: returnedGrade.c2.score,
        c3_score: returnedGrade.c3.score,
        c4_score: returnedGrade.c4.score,
        c5_score: returnedGrade.c5.score,
        ai_feedback_json: returnedGrade,
        created_at: new Date().toISOString(),
      };
      const nextList = [updated, ...savedEssays.filter((e) => e.id !== json.essayId)];
      setSavedEssays(nextList);
      patchEssays(nextList);

      if (json.writingProfile) {
        patchWritingProfile(json.writingProfile);
      }

      setReportOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Não foi possível avaliar a redação.",
      );
    } finally {
      setGrading(false);
    }
  };

  const handleSaveManualAdjustment = async () => {
    setSavingManual(true);
    setErrorMsg(null);
    try {
      const res = await saveEssayManualAdjustment({
        essayId,
        themeTitle: activeThemeTitle,
        finalText,
        lineCount: Math.max(1, lineCount),
        scores: manualScores,
        notes: manualNotes,
      });
      setEssayId(res.essayId);
      setGradeEngine("manual");
      if (gradeResult) {
        setGradeResult({
          ...gradeResult,
          c1: { ...gradeResult.c1, score: manualScores.c1 },
          c2: { ...gradeResult.c2, score: manualScores.c2 },
          c3: { ...gradeResult.c3, score: manualScores.c3 },
          c4: { ...gradeResult.c4, score: manualScores.c4 },
          c5: { ...gradeResult.c5, score: manualScores.c5 },
          overall_summary: `Nota ajustada manualmente para ${res.totalScore}/1000 pontos.`,
        });
      }
      if (res.writingProfile) {
        patchWritingProfile(res.writingProfile);
      }
      setStatusNotice(`Ajuste manual salvo: ${res.totalScore}/1000.`);
      setManualOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao salvar ajuste.");
    } finally {
      setSavingManual(false);
    }
  };

  const loadSavedEssay = (e: SavedEssayRow) => {
    setEssayId(e.id);
    setDraftText(e.draft_text);
    setFinalText(e.final_text);
    const matchingTheme = themes.find(
      (t) =>
        (e.exam_year && t.year === e.exam_year) ||
        t.title.toLowerCase() === e.theme_title.toLowerCase(),
    );
    if (matchingTheme) {
      setSelectedThemeKey(matchingTheme.id);
    } else {
      setSelectedThemeKey("custom");
      setCustomTheme(e.theme_title);
    }
    if (
      e.ai_feedback_json &&
      typeof e.ai_feedback_json === "object" &&
      "c1" in e.ai_feedback_json
    ) {
      setGradeResult(e.ai_feedback_json as GradeResult);
      setGradeEngine(
        (e.grader_engine as "gemini" | "local" | "manual") ?? "local",
      );
    } else {
      setGradeResult(null);
      setGradeEngine(null);
    }
    setHistoryOpen(false);
  };

  const dna = data.profile.writing_profile_json;
  const currentTotalScore = gradeResult
    ? gradeResult.c1.score +
      gradeResult.c2.score +
      gradeResult.c3.score +
      gradeResult.c4.score +
      gradeResult.c5.score
    : null;

  return (
    <div className="h-full flex flex-col gap-3 overflow-hidden">
      {/* Minimalist 1-Line Top Bar */}
      <header className="shrink-0 border border-border rounded-xl bg-card px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <select
            aria-label="Selecionar tema de redação"
            value={selectedThemeKey}
            onChange={(e) => setSelectedThemeKey(e.target.value)}
            className="h-8 max-w-[260px] sm:max-w-[340px] rounded-lg border border-border bg-background px-2.5 text-xs text-foreground truncate focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {inéditosThemes.length > 0 && (
              <optgroup label="Tendências 2026–2027 (Inéditos)">
                {inéditosThemes.map((t) => (
                  <option key={t.id} value={t.id}>
                    [2027] {t.title}
                  </option>
                ))}
              </optgroup>
            )}
            {oficialThemes.length > 0 && (
              <optgroup label="Oficiais ENEM">
                {oficialThemes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.year} — {t.title}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="custom">Tema Livre (Personalizado)</option>
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRandomTheme}
            title="Sortear tema aleatório"
            className="h-8 px-2.5 text-xs gap-1 shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Aleatório</span>
          </Button>

          <div className="hidden sm:flex items-center rounded-lg border border-border p-0.5 bg-background shrink-0">
            <button
              type="button"
              onClick={() => setSheetTab("definitiva")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                sheetTab === "definitiva"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Definitiva
            </button>
            <button
              type="button"
              onClick={() => setSheetTab("rascunho")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                sheetTab === "rascunho"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Rascunho
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={cn(
              "font-mono text-[11px] px-2 py-1 rounded-md border",
              lineCount > TOTAL_LINES
                ? "border-destructive/50 text-destructive bg-destructive/10"
                : lineCount >= 8
                  ? "border-border text-foreground bg-background"
                  : "border-border text-muted-foreground bg-background",
            )}
          >
            {lineCount}/{TOTAL_LINES} linhas · {displayWordCount} palavras
          </span>

          {/* Discrete 60-min Timer */}
          <div className="hidden lg:flex items-center gap-1 border border-border rounded-md px-2 py-1 bg-background font-mono text-[11px]">
            <Clock className="w-3 h-3 text-muted-foreground" />
            <span>{formatTimer(timerSeconds)}</span>
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              aria-label={timerRunning ? "Pausar cronômetro" : "Iniciar cronômetro"}
              className="text-muted-foreground hover:text-foreground p-0.5"
            >
              {timerRunning ? (
                <Pause className="w-3 h-3" />
              ) : (
                <Play className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(TIMER_DEFAULT_SECONDS);
              }}
              aria-label="Reiniciar cronômetro"
              className="text-muted-foreground hover:text-foreground p-0.5"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setProposalOpen(true)}
            className="h-8 text-xs gap-1"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Proposta</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSupportOpen(true)}
            className="h-8 text-xs gap-1"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Apoio</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setHistoryOpen(true)}
            className="h-8 text-xs gap-1"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Histórico & 1000</span>
          </Button>

          {gradeResult && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReportOpen(true)}
              className="h-8 text-xs gap-1 border-primary/40 text-primary"
            >
              <Award className="w-3.5 h-3.5" />
              <span>{currentTotalScore}</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSaveDraft}
            disabled={saving}
            className="h-8 text-xs gap-1"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Salvando..." : "Salvar"}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleGradeEssay}
            disabled={grading}
            className="h-8 text-xs gap-1 bg-[#1450F5] hover:bg-[#1450F5]/90 text-white"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{grading ? "Avaliando..." : "Avaliar Redação"}</span>
          </Button>
        </div>
      </header>

      {/* Inline status / error or custom theme input */}
      {(selectedThemeKey === "custom" || statusNotice || errorMsg) && (
        <div className="shrink-0 max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-2">
          {selectedThemeKey === "custom" && (
            <Input
              value={customTheme}
              onChange={(e) => setCustomTheme(e.target.value)}
              placeholder="Digite o tema livre da sua redação..."
              className="h-8 max-w-md text-xs"
            />
          )}
          {statusNotice && (
            <p className="text-xs text-muted-foreground">{statusNotice}</p>
          )}
          {errorMsg && (
            <p className="text-xs text-destructive font-medium">{errorMsg}</p>
          )}
        </div>
      )}

      {/* Centered Protagonist 30-Line Official Sheet */}
      <main className="flex-1 min-h-0 overflow-y-auto folio-scroll px-1 pb-4">
        <div className="max-w-4xl mx-auto space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-serif text-sm sm:text-base font-medium text-foreground truncate">
              {activeThemeTitle}
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground shrink-0">
              {sheetTab === "definitiva" ? "Folha Definitiva" : "Rascunho Livre"} · Mín. 8 linhas
            </span>
          </div>

          <div className="relative border border-border rounded-xl overflow-hidden bg-card shadow-sm">
            {/* Subtle watermark */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
            >
              <span className="text-3xl sm:text-4xl font-black uppercase tracking-widest -rotate-12 opacity-[0.03] select-none whitespace-nowrap">
                {sheetTab === "rascunho" ? "RASCUNHO ENEM" : "FOLHA DE REDAÇÃO ENEM"}
              </span>
            </div>

            <div className="relative flex">
              {/* Line Numbers 01..30 aligned to 28px */}
              <div
                aria-hidden="true"
                className="w-10 shrink-0 border-r border-border bg-muted/30 select-none"
              >
                {Array.from({ length: TOTAL_LINES }, (_, idx) => (
                  <div
                    key={idx}
                    style={{ height: `${LINE_HEIGHT_PX}px` }}
                    className="flex items-center justify-center font-mono text-[10px] text-muted-foreground border-b border-border/60 last:border-b-0"
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </div>
                ))}
              </div>

              <Textarea
                rows={TOTAL_LINES}
                value={currentText}
                onChange={(e) =>
                  sheetTab === "definitiva"
                    ? setFinalText(e.target.value)
                    : setDraftText(e.target.value)
                }
                placeholder={
                  sheetTab === "definitiva"
                    ? "Redija aqui sua versão definitiva (8 a 30 linhas). Use Enter para separar os 4 parágrafos (Introdução, D1, D2 e Conclusão)..."
                    : "Espaço para projeto de texto, tese, repertórios e rascunho livre..."
                }
                style={{
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent, transparent ${LINE_HEIGHT_PX - 1}px, var(--border) ${LINE_HEIGHT_PX - 1}px, var(--border) ${LINE_HEIGHT_PX}px)`,
                  lineHeight: `${LINE_HEIGHT_PX}px`,
                  minHeight: `${TOTAL_LINES * LINE_HEIGHT_PX}px`,
                }}
                className="flex-1 border-0 rounded-none bg-transparent font-serif text-[15px] px-4 py-0 resize-none focus-visible:ring-0"
              />
            </div>
          </div>
        </div>
      </main>

      {/* DRAWER 1: PROPOSTA & TEXTOS MOTIVADORES */}
      <Sheet open={proposalOpen} onOpenChange={setProposalOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto folio-scroll">
          <SheetHeader>
            <SheetTitle className="font-serif text-lg">Proposta de Redação</SheetTitle>
            <SheetDescription>
              {activeThemeObj?.source_type === "inedito"
                ? "Tema Inédito · Tendência 2026–2027"
                : activeThemeObj
                  ? `ENEM ${activeThemeObj.year}`
                  : "Tema Livre"}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-primary mb-1">
                Tema Proposto
              </p>
              <p className="font-serif text-base font-medium text-foreground">
                {activeThemeTitle}
              </p>
            </div>

            {activeThemeObj?.supporting_texts_json &&
            activeThemeObj.supporting_texts_json.length > 0 ? (
              <div className="space-y-3">
                <h4 className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                  Textos Motivadores
                </h4>
                {activeThemeObj.supporting_texts_json.map((st, idx) => {
                  const isObj = typeof st !== "string";
                  const label = isObj ? st.label ?? `Texto ${idx + 1}` : `Texto ${idx + 1}`;
                  const title = isObj ? st.title : undefined;
                  const body = isObj ? st.body : st;
                  const citation = isObj ? st.citation : undefined;

                  return (
                    <div
                      key={idx}
                      className="rounded-lg border border-border bg-card p-3.5 space-y-1.5"
                    >
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                        {label}
                      </div>
                      {title && (
                        <div className="font-serif text-sm font-medium text-foreground">
                          {title}
                        </div>
                      )}
                      {body && (
                        <p className="text-xs leading-relaxed text-foreground/90 whitespace-pre-line">
                          {body}
                        </p>
                      )}
                      {citation && (
                        <p className="text-[10px] text-right text-muted-foreground">
                          {citation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Desenvolva um texto dissertativo-argumentativo em modalidade escrita formal da língua portuguesa, apresentando proposta de intervenção que respeite os direitos humanos.
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* DRAWER 2: APOIO À ESCRITA (CONECTIVOS C4 + REPERTÓRIOS + CHECKLIST C5) */}
      <Sheet open={supportOpen} onOpenChange={setSupportOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto folio-scroll">
          <SheetHeader>
            <SheetTitle className="font-serif text-lg">Apoio à Escrita</SheetTitle>
            <SheetDescription>
              Banco de conectivos C4, repertórios coringa e checklist da conclusão C5.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-5">
            {/* Conectivos C4 */}
            <div className="space-y-2.5">
              <h4 className="font-mono text-xs uppercase tracking-wider text-primary">
                Banco de Conectivos (C4)
              </h4>
              {CONNECTIVES_BANK.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {grp.group}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.items.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          if (sheetTab === "definitiva") {
                            setFinalText((prev) => (prev ? `${prev} ${item} ` : `${item} `));
                          } else {
                            setDraftText((prev) => (prev ? `${prev} ${item} ` : `${item} `));
                          }
                          setStatusNotice(`Conectivo inserido: "${item}"`);
                        }}
                        className="px-2 py-1 rounded-md border border-border bg-background hover:border-primary/60 text-xs text-foreground transition-colors"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Repertórios Coringa */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <h4 className="font-mono text-xs uppercase tracking-wider text-primary">
                Repertórios Coringa por Eixo (C2)
              </h4>
              {REPERTOIRE_WILDCARDS.map((rep) => (
                <div
                  key={rep.axis}
                  className="rounded-lg border border-border bg-card p-3 space-y-1.5"
                >
                  <p className="text-xs font-semibold text-foreground">{rep.axis}</p>
                  <ul className="space-y-1 text-[11px] text-muted-foreground list-disc pl-4">
                    {rep.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Checklist C5 */}
            <div className="space-y-2 pt-2 border-t border-border">
              <h4 className="font-mono text-xs uppercase tracking-wider text-primary">
                Checklist Obrigatório da Conclusão (C5 — 200 pts)
              </h4>
              <div className="space-y-1.5">
                {C5_ELEMENTS.map((el) => (
                  <div
                    key={el.key}
                    className="rounded-lg border border-border bg-card px-3 py-2 text-xs"
                  >
                    <div className="font-medium text-foreground">{el.label}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {el.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* DRAWER 3: HISTÓRICO & REDAÇÕES NOTA 1000 */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto folio-scroll">
          <SheetHeader>
            <SheetTitle className="font-serif text-lg">
              Histórico & Redações Nota 1000
            </SheetTitle>
            <SheetDescription>
              Retome rascunhos ou estude a estrutura editorial de redações nota máxima.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-6">
            {/* Suas Redações */}
            <div className="space-y-2">
              <h4 className="font-mono text-xs uppercase tracking-wider text-primary">
                Suas Redações ({savedEssays.length})
              </h4>
              {savedEssays.length === 0 ? (
                <p className="text-xs text-muted-foreground border border-dashed border-border rounded-lg p-4 text-center">
                  Nenhuma redação salva ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedEssays.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => loadSavedEssay(e)}
                      className="w-full text-left rounded-lg border border-border hover:border-primary/60 bg-card p-3 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground line-clamp-1">
                          {e.theme_title}
                        </span>
                        {e.total_score !== null && (
                          <span className="font-mono text-xs font-bold text-primary shrink-0">
                            {e.total_score}/1000
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {new Date(e.created_at).toLocaleDateString("pt-BR")} ·{" "}
                        {e.line_count} linhas ·{" "}
                        {e.grader_engine === "gemini"
                          ? "IA Gemini"
                          : e.grader_engine === "local"
                            ? "Corretor Local"
                            : e.status === "graded"
                              ? "Manual"
                              : "Rascunho"}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Redações Nota 1000 */}
            <div className="space-y-2.5 pt-3 border-t border-border">
              <h4 className="font-mono text-xs uppercase tracking-wider text-primary flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                Exemplares Nota 1000 ({referenceEssays.length})
              </h4>
              {referenceEssays.map((ref) => {
                const isOpen = expandedRefId === ref.id;
                const paragraphs = formatReferenceEssayParagraphs(ref.essay_text);
                return (
                  <div
                    key={ref.id}
                    className="rounded-lg border border-border bg-card overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRefId(isOpen ? null : ref.id)
                      }
                      className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-muted/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] text-primary">
                          ENEM {ref.year} · {ref.author_label}
                        </div>
                        <div className="text-xs font-medium text-foreground line-clamp-1">
                          {ref.theme_title}
                        </div>
                      </div>
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 text-muted-foreground shrink-0 transition-transform",
                          isOpen && "rotate-180",
                        )}
                      />
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-border/60 space-y-3 bg-background/40">
                        <div className="space-y-2.5 font-serif text-[13.5px] leading-relaxed text-foreground">
                          {paragraphs.map((p, idx) => (
                            <p key={idx} className="indent-8 text-justify">
                              {p}
                            </p>
                          ))}
                        </div>
                        {ref.commentary_md && (
                          <div className="rounded-md bg-muted/50 p-2.5 text-[11px] text-muted-foreground leading-relaxed">
                            <span className="font-semibold text-foreground">
                              Comentário editorial:{" "}
                            </span>
                            {ref.commentary_md}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* DRAWER 4: BOLETIM DE CORREÇÃO C1–C5 */}
      <Sheet open={reportOpen} onOpenChange={setReportOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto folio-scroll">
          <SheetHeader>
            <SheetTitle className="font-serif text-lg flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-primary" />
              Boletim de Correção C1–C5
            </SheetTitle>
            <SheetDescription>
              {gradeEngine === "gemini"
                ? "Avaliação via Corretor IA Gemini"
                : gradeEngine === "manual"
                  ? "Avaliação com Ajuste Manual"
                  : "Avaliação via Corretor Automático Local (Cartilha INEP)"}
            </SheetDescription>
          </SheetHeader>

          {gradeResult && (
            <div className="mt-4 space-y-4">
              {/* Score Header + Engine Badge */}
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 flex items-center justify-between gap-3">
                <div>
                  <span className="inline-block font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-primary/15 text-primary font-semibold mb-1">
                    {gradeEngine === "gemini"
                      ? "Corretor IA Gemini"
                      : gradeEngine === "manual"
                        ? "Ajuste Manual"
                        : "Corretor Automático Local"}
                  </span>
                  <p className="text-xs text-muted-foreground">
                    {gradeResult.overall_summary}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-2xl font-bold text-primary">
                    {currentTotalScore}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    / 1000 pts
                  </div>
                </div>
              </div>

              {gradeResult.risk_alert?.has_risk && (
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 flex items-start gap-2 text-xs text-destructive">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">{gradeResult.risk_alert.reason}</div>
                    <div>{gradeResult.risk_alert.evidence}</div>
                  </div>
                </div>
              )}

              {/* C1..C5 Bars */}
              <div className="space-y-2.5">
                {INEP_RUBRIC_COMPETENCIES.map((comp) => {
                  const detail = gradeResult[comp.key];
                  const pct = Math.round((detail.score / 200) * 100);
                  return (
                    <div
                      key={comp.key}
                      className="rounded-lg border border-border bg-card p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          {comp.label} · {comp.shortTitle}
                        </span>
                        <span className="font-mono font-bold text-primary">
                          {detail.score}/200
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {detail.justification}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Highlights */}
              {gradeResult.highlights && gradeResult.highlights.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-mono text-xs uppercase tracking-wider text-primary">
                    Trechos Destacados ({gradeResult.highlights.length})
                  </h4>
                  {gradeResult.highlights.map((h, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-border bg-card p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-semibold text-primary">
                          {h.competence}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {h.issue}
                        </span>
                      </div>
                      <p className="italic text-foreground/90 bg-muted/40 px-2 py-1 rounded">
                        “{h.excerpt}”
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Sugestão: {h.rewrite_suggestion}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* DNA de Escrita */}
              {dna && (
                <div className="rounded-lg border border-border bg-card p-3.5 space-y-2">
                  <h4 className="font-mono text-xs uppercase tracking-wider text-primary">
                    Seu DNA de Escrita ({dna.essayCount} redações)
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded bg-muted/40 p-2">
                      <span className="text-[10px] text-muted-foreground block">
                        Ponto Forte
                      </span>
                      <span className="font-medium text-foreground">
                        {dna.strongest.label} ({dna.strongest.score})
                      </span>
                    </div>
                    <div className="rounded bg-muted/40 p-2">
                      <span className="text-[10px] text-muted-foreground block">
                        Prioridade de Evolução
                      </span>
                      <span className="font-medium text-foreground">
                        {dna.weakest.label} ({dna.weakest.score})
                      </span>
                    </div>
                  </div>
                  {dna.personalizedTips.length > 0 && (
                    <ul className="text-[11px] text-muted-foreground list-disc pl-4 space-y-0.5">
                      {dna.personalizedTips.slice(0, 3).map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Collapsible Manual Adjustment */}
              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setManualOpen((v) => !v)}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground flex items-center gap-1.5"
                >
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 transition-transform",
                      manualOpen && "rotate-180",
                    )}
                  />
                  Ajustar notas manualmente (opcional)
                </button>

                {manualOpen && (
                  <div className="mt-3 rounded-lg border border-border bg-card p-3 space-y-3">
                    {INEP_RUBRIC_COMPETENCIES.map((comp) => (
                      <div key={comp.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span>{comp.label}</span>
                          <span className="font-mono font-semibold">
                            {manualScores[comp.key]}
                          </span>
                        </div>
                        <div className="grid grid-cols-6 gap-1">
                          {LEVELS.map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() =>
                                setManualScores((prev) => ({
                                  ...prev,
                                  [comp.key]: lvl,
                                }))
                              }
                              className={cn(
                                "h-7 rounded border font-mono text-[11px]",
                                manualScores[comp.key] === lvl
                                  ? "border-primary bg-primary/15 text-foreground font-semibold"
                                  : "border-border text-muted-foreground",
                              )}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <Textarea
                      rows={2}
                      value={manualNotes}
                      onChange={(e) => setManualNotes(e.target.value)}
                      placeholder="Observações do ajuste manual..."
                      className="text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingManual}
                      onClick={handleSaveManualAdjustment}
                      className="w-full"
                    >
                      {savingManual ? "Salvando ajuste..." : "Salvar Ajuste Manual"}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
