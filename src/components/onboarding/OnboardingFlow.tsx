"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardPaste,
  Clock,
  FileUp,
  GraduationCap,
  Languages,
  Loader2,
  ShieldCheck,
  Target,
  Wrench,
} from "lucide-react";
import { completeOnboarding, skipOnboarding } from "@/app/actions/onboarding";
import { parseParticipantPaste } from "@/lib/parsers/inep-participant";
import { extractTextFromPdfFile } from "@/lib/parsers/pdf-client";
import { useWorkspace } from "@/lib/store/workspace-store";
import {
  computeCourseWeightsFromCutoffs,
  computeDailyGoalFromSchedule,
} from "@/lib/workspace/course-weights";
import type { MainBottleneck, QuotaProfile } from "@/lib/workspace/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const UF_OPTIONS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const SCORE_PRESETS = [600, 650, 700, 750, 800, 850, 900];
const DAYS_OPTIONS = [3, 4, 5, 6, 7];
const MINUTES_OPTIONS: Array<{ value: 30 | 60 | 120 | 180; label: string }> = [
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hora" },
  { value: 120, label: "2 horas" },
  { value: 180, label: "3h+" },
];

const BOTTLENECK_OPTIONS: Array<{
  value: MainBottleneck;
  title: string;
  desc: string;
}> = [
  {
    value: "base_teorica",
    title: "Base teórica",
    desc: "Lacunas de conteúdo que travam questões médias e difíceis.",
  },
  {
    value: "tempo",
    title: "Gestão de tempo",
    desc: "Falta de ritmo para fechar as 90 questões dentro das 5h–5h30.",
  },
  {
    value: "interpretacao",
    title: "Interpretação",
    desc: "Dificuldade em extrair o comando e eliminar distratores.",
  },
  {
    value: "redacao",
    title: "Redação INEP",
    desc: "Estrutura argumentativa, repertório e competências C1–C5.",
  },
];

const QUOTA_ITEMS: Array<{
  key: keyof QuotaProfile;
  label: string;
  hint: string;
}> = [
  {
    key: "escolaPublica",
    label: "Escola Pública",
    hint: "Cursou todo o Ensino Médio em escola pública",
  },
  {
    key: "baixaRenda",
    label: "Baixa Renda (≤ 1 SM)",
    hint: "Renda familiar bruta per capita de até 1 salário mínimo",
  },
  {
    key: "ppi",
    label: "PPI / Quilombola",
    hint: "Autodeclaração Preto, Pardo, Indígena ou Quilombola",
  },
  {
    key: "pcd",
    label: "PcD",
    hint: "Pessoa com Deficiência",
  },
  {
    key: "scResident",
    label: "Residente em SC",
    hint: "Elegível a programas estaduais (UDESC / Univ. Gratuita)",
  },
];

function inferMinutesFromProfile(
  dailyGoal: number,
  daysPerWeek: number,
  weeklyHours: number,
): 30 | 60 | 120 | 180 {
  if (dailyGoal >= 45) return 180;
  if (dailyGoal >= 30) return 120;
  if (dailyGoal <= 12) return 30;
  const approxMin = (weeklyHours * 60) / Math.max(1, daysPerWeek);
  if (approxMin >= 150) return 180;
  if (approxMin >= 90) return 120;
  if (approxMin <= 40) return 30;
  return 60;
}

function parseOptNum(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function OnboardingFlow({
  onComplete,
}: {
  onComplete?: () => void;
}) {
  const { data, patchProfile, refreshBootstrap, setOnboardingOpen } = useWorkspace();
  const profile = data.profile;
  const cutoffCourses = data.account.cutoffCourses;

  const [step, setStep] = useState<number>(1);
  const totalSteps = 7;

  // Step 1: Previous ENEM + PDF/Paste import
  const [hasPreviousEnem, setHasPreviousEnem] = useState<boolean>(
    profile.has_previous_enem ?? false,
  );
  const [pasteText, setPasteText] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [histYear, setHistYear] = useState("2025");
  const [histReg, setHistReg] = useState("");
  const [histLc, setHistLc] = useState("");
  const [histCh, setHistCh] = useState("");
  const [histCn, setHistCn] = useState("");
  const [histMt, setHistMt] = useState("");
  const [histEssay, setHistEssay] = useState("");
  const [histC1, setHistC1] = useState("");
  const [histC2, setHistC2] = useState("");
  const [histC3, setHistC3] = useState("");
  const [histC4, setHistC4] = useState("");
  const [histC5, setHistC5] = useState("");

  // Step 2: Target Course + UF + Auto Weights
  const [targetCourse, setTargetCourse] = useState(profile.target_course ?? "");
  const [targetUf, setTargetUf] = useState(profile.target_uf || "SC");
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Step 3: Language
  const [preferredLanguage, setPreferredLanguage] = useState<"ingles" | "espanhol">(
    profile.preferred_language ?? "ingles",
  );

  // Step 4: Score Goals
  const [goalLc, setGoalLc] = useState<number>(profile.target_score_lc ?? 700);
  const [goalCh, setGoalCh] = useState<number>(profile.target_score_ch ?? 700);
  const [goalCn, setGoalCn] = useState<number>(profile.target_score_cn ?? 700);
  const [goalMt, setGoalMt] = useState<number>(profile.target_score_mt ?? 750);
  const [goalEssay, setGoalEssay] = useState<number>(profile.target_score_essay ?? 900);

  // Step 5: Availability
  const [studyDaysPerWeek, setStudyDaysPerWeek] = useState<number>(
    profile.study_days_per_week || 5,
  );
  const [minutesPerDay, setMinutesPerDay] = useState<30 | 60 | 120 | 180>(() =>
    inferMinutesFromProfile(
      profile.daily_goal_questions || 20,
      profile.study_days_per_week || 5,
      profile.weekly_study_hours || 10,
    ),
  );

  // Step 6: Main Bottleneck
  const [mainBottleneck, setMainBottleneck] = useState<MainBottleneck>(
    profile.main_bottleneck ?? "base_teorica",
  );

  // Step 7: Quick Quota Profile
  const [quotaProfile, setQuotaProfile] = useState<QuotaProfile>(
    profile.quota_profile_json ?? {},
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uniqueCourseNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of cutoffCourses) {
      if (c.course_name) set.add(c.course_name.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [cutoffCourses]);

  const filteredCourses = useMemo(() => {
    const q = targetCourse.trim().toLowerCase();
    if (!q) return uniqueCourseNames.slice(0, 8);
    return uniqueCourseNames
      .filter((name) => name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [uniqueCourseNames, targetCourse]);

  const computedWeights = useMemo(
    () => computeCourseWeightsFromCutoffs(cutoffCourses, targetCourse, targetUf),
    [cutoffCourses, targetCourse, targetUf],
  );

  const scheduleSummary = useMemo(
    () => computeDailyGoalFromSchedule(studyDaysPerWeek, minutesPerDay),
    [studyDaysPerWeek, minutesPerDay],
  );

  const applyParsedText = (rawText: string, sourceLabel: string) => {
    const parsed = parseParticipantPaste(rawText);
    const extractedFields: string[] = [];

    if (parsed.year !== undefined) {
      setHistYear(String(parsed.year));
      extractedFields.push(`Ano ${parsed.year}`);
    }
    if (parsed.registrationNumber) {
      setHistReg(parsed.registrationNumber);
      extractedFields.push("Inscrição");
    }
    if (parsed.languageChoice) {
      setPreferredLanguage(parsed.languageChoice);
    }
    if (parsed.lcScore !== undefined) {
      setHistLc(String(parsed.lcScore));
      extractedFields.push("LC");
    }
    if (parsed.chScore !== undefined) {
      setHistCh(String(parsed.chScore));
      extractedFields.push("CH");
    }
    if (parsed.cnScore !== undefined) {
      setHistCn(String(parsed.cnScore));
      extractedFields.push("CN");
    }
    if (parsed.mtScore !== undefined) {
      setHistMt(String(parsed.mtScore));
      extractedFields.push("MT");
    }
    if (parsed.essayScore !== undefined) {
      setHistEssay(String(parsed.essayScore));
      extractedFields.push("Redação");
    }
    if (parsed.c1Score !== undefined) setHistC1(String(parsed.c1Score));
    if (parsed.c2Score !== undefined) setHistC2(String(parsed.c2Score));
    if (parsed.c3Score !== undefined) setHistC3(String(parsed.c3Score));
    if (parsed.c4Score !== undefined) setHistC4(String(parsed.c4Score));
    if (parsed.c5Score !== undefined) setHistC5(String(parsed.c5Score));

    if (extractedFields.length > 0) {
      setImportFeedback(
        `${sourceLabel}: extraído ${extractedFields.join(", ")}.`,
      );
    } else {
      setImportFeedback(
        "Não foi possível identificar notas automaticamente. Você pode preenchê-las manualmente abaixo.",
      );
    }
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    setPdfLoading(true);
    setImportFeedback(null);
    try {
      const text = await extractTextFromPdfFile(file);
      setPasteText(text);
      applyParsedText(text, `PDF "${file.name}"`);
    } catch (err) {
      setImportFeedback(
        err instanceof Error ? err.message : "Falha ao ler o PDF no navegador.",
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    setError(null);
    try {
      const hasAnyHistoryScore =
        hasPreviousEnem &&
        Boolean(histLc || histCh || histCn || histMt || histEssay);

      const payload = {
        hasPreviousEnem,
        targetCourse: targetCourse.trim() || null,
        targetUf: targetUf.toUpperCase(),
        targetScoreLc: goalLc,
        targetScoreCh: goalCh,
        targetScoreCn: goalCn,
        targetScoreMt: goalMt,
        targetScoreEssay: Math.round(goalEssay),
        weeklyStudyHours: scheduleSummary.weeklyStudyHours,
        studyDaysPerWeek,
        dailyGoalQuestions: scheduleSummary.dailyGoalQuestions,
        mainBottleneck,
        quotaProfile,
        courseWeights: computedWeights,
        preferredLanguage,
        initialHistory: hasAnyHistoryScore
          ? {
              year: Number(histYear) || 2025,
              registrationNumber: histReg || null,
              languageChoice: preferredLanguage,
              lcScore: parseOptNum(histLc),
              chScore: parseOptNum(histCh),
              cnScore: parseOptNum(histCn),
              mtScore: parseOptNum(histMt),
              essayScore: parseOptNum(histEssay),
              c1Score: parseOptNum(histC1),
              c2Score: parseOptNum(histC2),
              c3Score: parseOptNum(histC3),
              c4Score: parseOptNum(histC4),
              c5Score: parseOptNum(histC5),
            }
          : null,
      };

      await completeOnboarding(payload);

      patchProfile({
        onboarding_completed: true,
        has_previous_enem: hasPreviousEnem,
        target_course: payload.targetCourse,
        target_uf: payload.targetUf,
        target_score_lc: payload.targetScoreLc,
        target_score_ch: payload.targetScoreCh,
        target_score_cn: payload.targetScoreCn,
        target_score_mt: payload.targetScoreMt,
        target_score_essay: payload.targetScoreEssay,
        weekly_study_hours: payload.weeklyStudyHours,
        study_days_per_week: payload.studyDaysPerWeek,
        daily_goal_questions: payload.dailyGoalQuestions,
        main_bottleneck: payload.mainBottleneck,
        quota_profile_json: payload.quotaProfile,
        course_weights_json: payload.courseWeights,
        preferred_language: payload.preferredLanguage,
      });

      await refreshBootstrap();
      setOnboardingOpen(false);
      onComplete?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar diagnóstico.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await skipOnboarding();
      patchProfile({ onboarding_completed: true });
      setOnboardingOpen(false);
      onComplete?.();
    } catch {
      setOnboardingOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono uppercase tracking-wider">
            Diagnóstico · Etapa {step} de {totalSteps}
          </span>
          <button
            type="button"
            onClick={handleSkip}
            disabled={saving}
            className="hover:text-foreground transition-colors underline underline-offset-4"
          >
            Pular por agora
          </button>
        </div>
        <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${(step / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      {/* STEP 1: Já fez o ENEM antes? */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold">
              1. Você já fez o ENEM antes?
            </h3>
            <p className="text-sm text-muted-foreground">
              Se já possui boletim ou PDF da Página do Participante, importamos
              suas notas automaticamente sem usar IA.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setHasPreviousEnem(true)}
              className={cn(
                "p-4 rounded-xl border text-left transition-colors",
                hasPreviousEnem
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-card hover:border-primary/40",
              )}
            >
              <div className="font-medium text-sm">Sim, já fiz</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Importar PDF, colar boletim ou digitar notas
              </div>
            </button>
            <button
              type="button"
              onClick={() => setHasPreviousEnem(false)}
              className={cn(
                "p-4 rounded-xl border text-left transition-colors",
                !hasPreviousEnem
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-card hover:border-primary/40",
              )}
            >
              <div className="font-medium text-sm">Não, é minha 1ª vez</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Vamos calibrar sua trilha pelas suas metas
              </div>
            </button>
          </div>

          {hasPreviousEnem && (
            <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  Importação rápida (PDF ou Texto do INEP)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => handlePdfUpload(e.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pdfLoading}
                    onClick={() => pdfInputRef.current?.click()}
                  >
                    {pdfLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileUp className="w-3.5 h-3.5" />
                    )}
                    Enviar PDF
                  </Button>
                </div>
              </div>

              <Textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted) {
                    setTimeout(() => applyParsedText(pasted, "Texto colado"), 10);
                  }
                }}
                placeholder="Cole aqui o texto da Página do Participante (Ctrl+V) ou envie o PDF acima..."
                className="text-xs"
              />

              {pasteText.trim() && (
                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => applyParsedText(pasteText, "Texto")}
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Extrair notas do texto
                  </Button>
                  {importFeedback && (
                    <span className="text-xs text-primary font-medium">
                      {importFeedback}
                    </span>
                  )}
                </div>
              )}

              {!pasteText.trim() && importFeedback && (
                <p className="text-xs text-primary">{importFeedback}</p>
              )}

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                <div>
                  <label className="text-[11px] text-muted-foreground">Ano</label>
                  <Input
                    value={histYear}
                    onChange={(e) => setHistYear(e.target.value)}
                    placeholder="2025"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">LC</label>
                  <Input
                    value={histLc}
                    onChange={(e) => setHistLc(e.target.value)}
                    placeholder="620"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">CH</label>
                  <Input
                    value={histCh}
                    onChange={(e) => setHistCh(e.target.value)}
                    placeholder="650"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">CN</label>
                  <Input
                    value={histCn}
                    onChange={(e) => setHistCn(e.target.value)}
                    placeholder="610"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">MT</label>
                  <Input
                    value={histMt}
                    onChange={(e) => setHistMt(e.target.value)}
                    placeholder="700"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Redação</label>
                  <Input
                    value={histEssay}
                    onChange={(e) => setHistEssay(e.target.value)}
                    placeholder="880"
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Curso-alvo + UF */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-primary" />
              2. Qual é o seu curso-alvo e estado?
            </h3>
            <p className="text-sm text-muted-foreground">
              Calculamos automaticamente os pesos do curso pelas notas de corte
              reais do nosso catálogo.
            </p>
          </div>

          <div className="grid sm:grid-cols-12 gap-3">
            <div className="sm:col-span-9 relative space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Curso desejado
              </label>
              <Input
                value={targetCourse}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                onChange={(e) => {
                  setTargetCourse(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Ex.: Medicina, Ciência da Computação, Direito..."
              />
              {showSuggestions && filteredCourses.length > 0 && (
                <div className="absolute z-20 left-0 right-0 top-full mt-1 rounded-xl border border-border bg-popover shadow-lg max-h-44 overflow-y-auto p-1">
                  {filteredCourses.map((courseName) => (
                    <button
                      key={courseName}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setTargetCourse(courseName);
                        setShowSuggestions(false);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-muted transition-colors"
                    >
                      {courseName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="sm:col-span-3 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                UF
              </label>
              <select
                value={targetUf}
                onChange={(e) => setTargetUf(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm"
              >
                {UF_OPTIONS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {computedWeights ? (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  Pesos médios detectados{" "}
                  {computedWeights.institutionSample
                    ? `(${computedWeights.institutionSample})`
                    : ""}
                </span>
                {computedWeights.referenceCutoff && (
                  <span className="font-mono text-primary font-semibold">
                    Corte ref.: {computedWeights.referenceCutoff}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-5 gap-2 text-center font-mono text-xs">
                {[
                  { label: "LC", val: computedWeights.lc },
                  { label: "CH", val: computedWeights.ch },
                  { label: "CN", val: computedWeights.cn },
                  { label: "MT", val: computedWeights.mt },
                  { label: "RED", val: computedWeights.essay },
                ].map((w) => (
                  <div
                    key={w.label}
                    className="rounded-lg border border-border bg-card py-1.5"
                  >
                    <div className="text-[10px] text-muted-foreground">
                      {w.label}
                    </div>
                    <div className="font-semibold">{w.val}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Dica: escolha uma sugestão da lista para aplicar os pesos oficiais
              do SiSU/UDESC automaticamente.
            </p>
          )}
        </div>
      )}

      {/* STEP 3: Língua Estrangeira */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold flex items-center gap-2">
              <Languages className="w-5 h-5 text-primary" />
              3. Qual língua estrangeira você escolheu?
            </h3>
            <p className="text-sm text-muted-foreground">
              Filtra automaticamente as 5 questões iniciais de Linguagens nos
              seus simulados e estudos.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                {
                  value: "ingles",
                  title: "Inglês",
                  desc: "Questões 01 a 05 (opção Inglês)",
                },
                {
                  value: "espanhol",
                  title: "Espanhol",
                  desc: "Questões 01 a 05 (opção Espanhol)",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPreferredLanguage(opt.value)}
                className={cn(
                  "p-4 rounded-xl border text-left transition-colors",
                  preferredLanguage === opt.value
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-card hover:border-primary/40",
                )}
              >
                <div className="font-medium text-sm flex items-center justify-between">
                  {opt.title}
                  {preferredLanguage === opt.value && (
                    <Check className="w-4 h-4 text-primary" />
                  )}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STEP 4: Metas por área */}
      {step === 4 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              4. Quais são suas metas de nota por área?
            </h3>
            <p className="text-sm text-muted-foreground">
              Toque em um patamar rápido ou ajuste o valor exato de cada área.
            </p>
          </div>

          <div className="space-y-3 max-h-[46vh] overflow-y-auto pr-1 folio-scroll">
            {[
              { label: "Linguagens (LC)", value: goalLc, setter: setGoalLc },
              { label: "Ciências Humanas (CH)", value: goalCh, setter: setGoalCh },
              { label: "Ciências da Natureza (CN)", value: goalCn, setter: setGoalCn },
              { label: "Matemática (MT)", value: goalMt, setter: setGoalMt },
              { label: "Redação (INEP)", value: goalEssay, setter: setGoalEssay },
            ].map((area) => (
              <div
                key={area.label}
                className="rounded-xl border border-border bg-card p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">{area.label}</span>
                  <Input
                    type="number"
                    min={0}
                    max={1000}
                    value={area.value}
                    onChange={(e) => area.setter(Number(e.target.value) || 0)}
                    className="w-20 h-7 text-xs font-mono text-right"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SCORE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => area.setter(preset)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg font-mono text-xs border transition-colors",
                        area.value === preset
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 5: Disponibilidade real */}
      {step === 5 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary" />
              5. Qual é a sua disponibilidade real de estudo?
            </h3>
            <p className="text-sm text-muted-foreground">
              Definimos sua meta diária de questões e carga semanal para evitar
              atrasos ou sobrecarga.
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Dias disponíveis por semana
              </label>
              <div className="grid grid-cols-5 gap-2">
                {DAYS_OPTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setStudyDaysPerWeek(d)}
                    className={cn(
                      "py-2.5 rounded-xl border font-mono text-sm transition-colors",
                      studyDaysPerWeek === d
                        ? "border-primary bg-primary/10 text-foreground font-semibold"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Tempo líquido por dia
              </label>
              <div className="grid grid-cols-4 gap-2">
                {MINUTES_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMinutesPerDay(opt.value)}
                    className={cn(
                      "py-2.5 rounded-xl border text-xs font-medium transition-colors",
                      minutesPerDay === opt.value
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                Meta automática calculada:
              </span>
              <span className="font-mono text-sm font-semibold text-primary">
                {scheduleSummary.dailyGoalQuestions} questões/dia ·{" "}
                {scheduleSummary.weeklyStudyHours}h/semana
              </span>
            </div>
          </div>
        </div>
      )}

      {/* STEP 6: Maior gargalo atual */}
      {step === 6 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold flex items-center gap-2">
              <Wrench className="w-5 h-5 text-primary" />
              6. Qual é o seu maior gargalo hoje?
            </h3>
            <p className="text-sm text-muted-foreground">
              Usamos isso para priorizar sua recomendação diária no Painel.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {BOTTLENECK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMainBottleneck(opt.value)}
                className={cn(
                  "p-4 rounded-xl border text-left transition-colors",
                  mainBottleneck === opt.value
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-card hover:border-primary/40",
                )}
              >
                <div className="font-medium text-sm flex items-center justify-between">
                  {opt.title}
                  {mainBottleneck === opt.value && (
                    <Check className="w-4 h-4 text-primary" />
                  )}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STEP 7: Perfil de cotas rápido opcional */}
      {step === 7 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-semibold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" />
              7. Perfil de cotas e programas (opcional)
            </h3>
            <p className="text-sm text-muted-foreground">
              Pré-configura o Simulador de Ingresso (SiSU, ProUni, UDESC e
              Universidade Gratuita).
            </p>
          </div>

          <div className="space-y-2">
            {QUOTA_ITEMS.map((item) => {
              const checked = Boolean(quotaProfile[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setQuotaProfile((prev) => ({
                      ...prev,
                      [item.key]: !prev[item.key],
                    }))
                  }
                  className={cn(
                    "w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors",
                    checked
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-card hover:border-primary/40",
                  )}
                >
                  <div>
                    <div className="text-sm font-medium">{item.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.hint}
                    </div>
                  </div>
                  <div
                    className={cn(
                      "size-5 rounded-md border flex items-center justify-center shrink-0",
                      checked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border",
                    )}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
        <Button
          type="button"
          variant="outline"
          size="md"
          disabled={step === 1 || saving}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>

        {step < totalSteps ? (
          <Button
            type="button"
            size="md"
            onClick={() => setStep((s) => Math.min(totalSteps, s + 1))}
          >
            Continuar
            <ArrowRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            disabled={saving}
            onClick={handleFinish}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                Concluir Diagnóstico
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
