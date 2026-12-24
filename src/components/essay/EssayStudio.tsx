"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Save, Sparkles, XCircle } from "lucide-react";
import { saveEssayDraft } from "@/app/actions/essay";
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
  total_score: number | null;
  c1_score: number | null;
  c2_score: number | null;
  c3_score: number | null;
  c4_score: number | null;
  c5_score: number | null;
  ai_feedback_json: GradeResult | null;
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

function estimateLines(text: string): number {
  if (!text.trim()) return 0;
  return text.split("\n").reduce((sum, line) => {
    const wrapped = Math.max(1, Math.ceil(line.length / 72));
    return sum + wrapped;
  }, 0);
}

export function EssayStudio({
  themes,
  referenceEssays,
  savedEssays,
}: {
  themes: EssayThemeRow[];
  referenceEssays: ReferenceEssayRow[];
  savedEssays: SavedEssayRow[];
}) {
  const defaultTheme = themes[0] ?? null;
  const [selectedYear, setSelectedYear] = useState<string>(
    defaultTheme ? String(defaultTheme.year) : "custom",
  );
  const [customTheme, setCustomTheme] = useState("");
  const [essayId, setEssayId] = useState<string | null>(null);
  const [sheetTab, setSheetTab] = useState<"rascunho" | "definitiva">("definitiva");
  const [draftText, setDraftText] = useState("");
  const [finalText, setFinalText] = useState("");
  const [saving, setSaving] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gradeData, setGradeData] = useState<{
    totalScore: number;
    grade: GradeResult;
  } | null>(null);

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

  const lineCount = estimateLines(finalText);

  const handleSaveDraft = async () => {
    setSaving(true);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const handleGrade = async () => {
    if (finalText.trim().length < 20) {
      setError("Escreva sua redação na aba Versão Definitiva antes de enviar para correção.");
      return;
    }
    setGrading(true);
    setError(null);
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
      if (!res.ok) throw new Error(json.error ?? "Erro na correção.");
      setEssayId(json.essayId);
      setGradeData({ totalScore: json.totalScore, grade: json.grade });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao corrigir redação.");
    } finally {
      setGrading(false);
    }
  };

  return (
    <Tabs defaultValue="escrever" className="space-y-6">
      <TabsList>
        <TabsTrigger value="escrever">Escrever & Corrigir</TabsTrigger>
        <TabsTrigger value="historico">Minhas Redações ({savedEssays.length})</TabsTrigger>
        <TabsTrigger value="nota1000">Biblioteca Nota 1000 ({referenceEssays.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="escrever" className="space-y-6">
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Theme + Instructions */}
          <div className="lg:col-span-4 border border-border rounded-lg p-5 bg-card space-y-4">
            <div className="space-y-1.5">
              <label className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Proposta de Redação
              </label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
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
              <h2 className="font-serif text-lg font-medium leading-snug">
                {activeThemeTitle}
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Desenvolva um texto dissertativo-argumentativo em modalidade escrita
                formal da língua portuguesa sobre o tema acima, apresentando
                proposta de intervenção que respeite os direitos humanos.
              </p>
            </div>

            <div className="border-t border-border pt-3 space-y-1.5 text-xs text-muted-foreground">
              <div className="flex justify-between font-mono">
                <span>Linhas estimadas:</span>
                <span
                  className={cn(
                    "font-semibold",
                    lineCount > 30
                      ? "text-destructive"
                      : lineCount < 8
                        ? "text-amber-400"
                        : "text-primary",
                  )}
                >
                  {lineCount} / 30
                </span>
              </div>
              {lineCount > 0 && lineCount < 8 && (
                <p className="text-[11px] text-amber-400">
                  Atenção: textos com até 7 linhas são anulados por insuficiência na banca oficial.
                </p>
              )}
              {lineCount > 30 && (
                <p className="text-[11px] text-destructive">
                  Limite oficial de 30 linhas ultrapassado.
                </p>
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
                    "px-3 py-1 rounded text-xs font-medium border",
                    sheetTab === "definitiva"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground",
                  )}
                >
                  Versão Definitiva
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab("rascunho")}
                  className={cn(
                    "px-3 py-1 rounded text-xs font-medium border",
                    sheetTab === "rascunho"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground",
                  )}
                >
                  Rascunho
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSaveDraft}
                  disabled={saving}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  {saving ? "Salvando..." : "Salvar rascunho"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleGrade}
                  disabled={grading}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  {grading ? "Corrigindo (C1–C5)..." : "Corrigir com Banca IA"}
                </Button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-destructive border border-destructive/40 rounded p-2.5">
                {error}
              </p>
            )}

            <Textarea
              value={sheetTab === "definitiva" ? finalText : draftText}
              onChange={(e) =>
                sheetTab === "definitiva"
                  ? setFinalText(e.target.value)
                  : setDraftText(e.target.value)
              }
              rows={18}
              placeholder={
                sheetTab === "definitiva"
                  ? "Redija aqui a versão definitiva (entre 8 e 30 linhas)..."
                  : "Espaço livre para rascunho e projeto de texto..."
              }
              className="essay-ruled-sheet font-serif text-[15px] min-h-[480px] resize-y bg-background/50 p-4"
            />
          </div>
        </div>

        {/* Grading Result */}
        {gradeData && (
          <section className="border border-border rounded-lg p-6 bg-card space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  Laudo Calibrado · Cartilha INEP 2025
                </p>
                <h3 className="font-serif text-2xl font-medium">
                  Resultado da Avaliação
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
                <div className="flex items-center gap-2 text-sm font-medium text-amber-300">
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
                <div key={comp.key} className="border border-border rounded-md p-3 bg-background/50 space-y-1.5">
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

            <div className="border border-border rounded-md p-4 bg-background/40 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Checklist C5 — 5 Elementos da Proposta de Intervenção
              </p>
              <div className="flex flex-wrap gap-3 text-xs">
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
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                          : "border-destructive/40 bg-destructive/10 text-destructive",
                      )}
                    >
                      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {el.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {gradeData.grade.highlights.length > 0 && (
              <div className="space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Trechos Destacados & Sugestões de Reescrita
                </p>
                <div className="grid md:grid-cols-2 gap-3">
                  {gradeData.grade.highlights.map((h, i) => (
                    <div key={i} className="border border-border rounded-md p-3.5 bg-background/50 space-y-2 text-xs">
                      <div className="font-mono text-[10px] text-primary">{h.competence}</div>
                      <p className="italic text-muted-foreground">“{h.excerpt}”</p>
                      <p>
                        <strong>Problema:</strong> {h.issue}
                      </p>
                      <p className="text-emerald-300/90">
                        <strong>Reescrita sugerida:</strong> {h.rewrite_suggestion}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-border pt-4 text-sm space-y-2">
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
            Você ainda não salvou ou corrigiu nenhuma redação.
          </p>
        ) : (
          savedEssays.map((e) => (
            <div
              key={e.id}
              className="border border-border rounded-lg p-4 bg-card flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="font-medium text-sm">{e.theme_title}</div>
                <div className="font-mono text-xs text-muted-foreground">
                  {new Date(e.created_at).toLocaleDateString("pt-BR")} · {e.line_count} linhas ·{" "}
                  {e.status === "graded" ? "Corrigida" : "Rascunho"}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {e.total_score !== null && (
                  <span className="font-mono text-lg font-semibold text-primary">
                    {e.total_score} pts
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEssayId(e.id);
                    setDraftText(e.draft_text);
                    setFinalText(e.final_text);
                    if (e.ai_feedback_json) {
                      setGradeData({
                        totalScore: e.total_score ?? 0,
                        grade: e.ai_feedback_json,
                      });
                    }
                  }}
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
            <article key={ref.id} className="border border-border rounded-lg p-6 bg-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <span className="font-mono text-xs text-primary">
                    ENEM {ref.year} · Nota 1000
                  </span>
                  <h3 className="font-serif text-xl font-medium">{ref.theme_title}</h3>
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
