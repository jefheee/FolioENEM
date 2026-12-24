"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardPaste,
  Clock,
  Compass,
  FileCheck2,
  Loader2,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { parseParticipantPaste } from "@/lib/parsers/inep-participant";
import {
  completeOnboarding,
  createDiagnosticSimulation,
  skipOnboarding,
} from "@/app/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type SelfLevel = "iniciante" | "intermediario" | "avancado";
type AreaKey = "LC" | "CH" | "CN" | "MT" | "REDACAO";

export interface OnboardingInitialData {
  fullName: string | null;
  targetCourse: string;
  preferredLanguage: "ingles" | "espanhol";
  weeklyStudyHours: number;
  targetScoreLc: number | null;
  targetScoreCh: number | null;
  targetScoreCn: number | null;
  targetScoreMt: number | null;
  targetScoreEssay: number | null;
}

const AREAS_SELF_ASSESSMENT: {
  key: AreaKey;
  label: string;
  hint: string;
}[] = [
  { key: "LC", label: "Linguagens e Códigos", hint: "Interpretação, literatura e língua estrangeira" },
  { key: "CH", label: "Ciências Humanas", hint: "História, Geografia, Filosofia e Sociologia" },
  { key: "CN", label: "Ciências da Natureza", hint: "Física, Química e Biologia" },
  { key: "MT", label: "Matemática", hint: "Aritmética, funções, geometria e probabilidade" },
  { key: "REDACAO", label: "Redação (INEP)", hint: "Texto dissertativo-argumentativo nas 5 competências" },
];

const LEVEL_OPTIONS: { value: SelfLevel; label: string }[] = [
  { value: "iniciante", label: "Iniciante" },
  { value: "intermediario", label: "Intermediário" },
  { value: "avancado", label: "Avançado" },
];

const HOUR_PRESETS = [6, 10, 15, 20, 30];

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseOptionalInt(raw: string): number | null {
  const n = parseOptionalNumber(raw);
  return n === null ? null : Math.round(n);
}

export function OnboardingFlow({
  initial,
}: {
  initial: OnboardingInitialData;
}) {
  const router = useRouter();

  // Passo 1 = pergunta inicial; Passo 2 e 3 dependem de hasPreviousEnem
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [hasPreviousEnem, setHasPreviousEnem] = useState<boolean | null>(null);

  // Histórico rápido (quando hasPreviousEnem === true)
  const [includeHistory, setIncludeHistory] = useState(true);
  const [pasteText, setPasteText] = useState("");
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null);
  const [histYear, setHistYear] = useState("2025");
  const [histRegistrationNumber, setHistRegistrationNumber] = useState("");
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

  // Metas & Rotina (ambos os caminhos)
  const [targetCourse, setTargetCourse] = useState(initial.targetCourse);
  const [preferredLanguage, setPreferredLanguage] = useState<
    "ingles" | "espanhol"
  >(initial.preferredLanguage);
  const [weeklyStudyHours, setWeeklyStudyHours] = useState<number>(
    initial.weeklyStudyHours || 10,
  );
  const [goalLc, setGoalLc] = useState(
    initial.targetScoreLc ? String(initial.targetScoreLc) : "680",
  );
  const [goalCh, setGoalCh] = useState(
    initial.targetScoreCh ? String(initial.targetScoreCh) : "700",
  );
  const [goalCn, setGoalCn] = useState(
    initial.targetScoreCn ? String(initial.targetScoreCn) : "680",
  );
  const [goalMt, setGoalMt] = useState(
    initial.targetScoreMt ? String(initial.targetScoreMt) : "760",
  );
  const [goalEssay, setGoalEssay] = useState(
    initial.targetScoreEssay ? String(initial.targetScoreEssay) : "900",
  );

  // Autoavaliação rápida (quando hasPreviousEnem === false)
  const [selfAssessment, setSelfAssessment] = useState<
    Record<AreaKey, SelfLevel>
  >({
    LC: "intermediario",
    CH: "intermediario",
    CN: "iniciante",
    MT: "iniciante",
    REDACAO: "intermediario",
  });

  // Estados de envio
  const [submitting, setSubmitting] = useState(false);
  const [startingDiagnostic, setStartingDiagnostic] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firstName = initial.fullName?.trim().split(/\s+/)[0] ?? null;

  const handleSkip = async () => {
    setSkipping(true);
    setError(null);
    try {
      await skipOnboarding();
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível pular agora.",
      );
      setSkipping(false);
    }
  };

  const handleExtractPaste = () => {
    setError(null);
    const parsed = parseParticipantPaste(pasteText);
    const found: string[] = [];

    if (parsed.year !== undefined) {
      setHistYear(String(parsed.year));
      found.push(`Ano ${parsed.year}`);
    }
    if (parsed.registrationNumber) {
      setHistRegistrationNumber(parsed.registrationNumber);
    }
    if (parsed.languageChoice) {
      setPreferredLanguage(parsed.languageChoice);
    }
    if (parsed.lcScore !== undefined) {
      setHistLc(String(parsed.lcScore));
      found.push(`LC ${parsed.lcScore}`);
    }
    if (parsed.chScore !== undefined) {
      setHistCh(String(parsed.chScore));
      found.push(`CH ${parsed.chScore}`);
    }
    if (parsed.cnScore !== undefined) {
      setHistCn(String(parsed.cnScore));
      found.push(`CN ${parsed.cnScore}`);
    }
    if (parsed.mtScore !== undefined) {
      setHistMt(String(parsed.mtScore));
      found.push(`MT ${parsed.mtScore}`);
    }
    if (parsed.essayScore !== undefined) {
      setHistEssay(String(parsed.essayScore));
      found.push(`Redação ${parsed.essayScore}`);
    }
    if (parsed.c1Score !== undefined) setHistC1(String(parsed.c1Score));
    if (parsed.c2Score !== undefined) setHistC2(String(parsed.c2Score));
    if (parsed.c3Score !== undefined) setHistC3(String(parsed.c3Score));
    if (parsed.c4Score !== undefined) setHistC4(String(parsed.c4Score));
    if (parsed.c5Score !== undefined) setHistC5(String(parsed.c5Score));

    if (found.length === 0) {
      setPasteFeedback(
        "Nenhuma nota reconhecida automaticamente. Você pode digitar os valores abaixo ou pular o lançamento por enquanto.",
      );
    } else {
      setPasteFeedback(`Extraído sem IA: ${found.join(" · ")}.`);
    }
  };

  const buildOnboardingPayload = () => {
    const hasHistoryNumbers =
      hasPreviousEnem === true &&
      includeHistory &&
      Boolean(
        histLc.trim() ||
          histCh.trim() ||
          histCn.trim() ||
          histMt.trim() ||
          histEssay.trim(),
      );

    const parsedYear = Number(histYear);
    const initialHistory =
      hasHistoryNumbers &&
      Number.isInteger(parsedYear) &&
      parsedYear >= 2009 &&
      parsedYear <= 2030
        ? {
            year: parsedYear,
            registrationNumber: histRegistrationNumber.trim() || null,
            languageChoice: preferredLanguage,
            lcScore: parseOptionalNumber(histLc),
            chScore: parseOptionalNumber(histCh),
            cnScore: parseOptionalNumber(histCn),
            mtScore: parseOptionalNumber(histMt),
            essayScore: parseOptionalInt(histEssay),
            c1Score: parseOptionalInt(histC1),
            c2Score: parseOptionalInt(histC2),
            c3Score: parseOptionalInt(histC3),
            c4Score: parseOptionalInt(histC4),
            c5Score: parseOptionalInt(histC5),
          }
        : undefined;

    return {
      hasPreviousEnem: hasPreviousEnem ?? false,
      targetCourse: targetCourse.trim() || null,
      preferredLanguage,
      weeklyStudyHours: Math.max(1, Math.min(80, Number(weeklyStudyHours) || 10)),
      targetScoreLc: parseOptionalNumber(goalLc),
      targetScoreCh: parseOptionalNumber(goalCh),
      targetScoreCn: parseOptionalNumber(goalCn),
      targetScoreMt: parseOptionalNumber(goalMt),
      targetScoreEssay: parseOptionalInt(goalEssay),
      selfAssessment:
        hasPreviousEnem === false ? selfAssessment : undefined,
      initialHistory,
    };
  };

  const handleFinishToDashboard = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await completeOnboarding(buildOnboardingPayload());
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar sua configuração inicial.",
      );
      setSubmitting(false);
    }
  };

  const handleFinishAndStartDiagnostic = async () => {
    setStartingDiagnostic(true);
    setError(null);
    try {
      await completeOnboarding(buildOnboardingPayload());
      const { simulationId } =
        await createDiagnosticSimulation(preferredLanguage);
      router.push(`/simulados/${simulationId}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível iniciar o Mini-Simulado Diagnóstico.",
      );
      setStartingDiagnostic(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Topo com progresso e botão discreto Pular */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  step === n
                    ? "w-8 bg-primary"
                    : step > n
                      ? "w-5 bg-primary/50"
                      : "w-5 bg-border",
                )}
              />
            ))}
            <span className="font-mono text-[11px] text-muted-foreground ml-1 tabular-nums">
              Passo {step} de 3
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          disabled={skipping || submitting || startingDiagnostic}
          className="text-xs text-muted-foreground hover:text-foreground transition underline-offset-4 hover:underline disabled:opacity-50"
        >
          {skipping ? "Redirecionando..." : "Pular por enquanto"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* PASSO 1: Já fez o ENEM? */}
      {step === 1 && (
        <div className="border border-border rounded-xl bg-card p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="font-serif text-3xl font-medium tracking-tight">
              {firstName
                ? `${firstName}, você já fez alguma edição do ENEM?`
                : "Você já fez alguma edição do ENEM?"}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Usamos essa resposta para calibrar seu Radar de Prioridades e
              escolher o ponto de partida mais útil para a sua rotina.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                setHasPreviousEnem(true);
                setIncludeHistory(true);
                setStep(2);
              }}
              className="group text-left border border-border hover:border-primary rounded-xl p-5 bg-background/60 hover:bg-primary/5 transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-lg bg-primary/12 border border-primary/30 flex items-center justify-center text-primary">
                  <FileCheck2 className="w-4 h-4" />
                </div>
                <h2 className="font-serif text-lg font-medium text-foreground">
                  Sim, já fiz o ENEM
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Importe rapidamente suas notas anteriores (colando da Página
                  do Participante ou digitando) e defina suas metas.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Continuar com meu histórico
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHasPreviousEnem(false);
                setStep(2);
              }}
              className="group text-left border border-border hover:border-primary rounded-xl p-5 bg-background/60 hover:bg-primary/5 transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-lg bg-primary/12 border border-primary/30 flex items-center justify-center text-primary">
                  <Compass className="w-4 h-4" />
                </div>
                <h2 className="font-serif text-lg font-medium text-foreground">
                  Não, esta será minha primeira vez / sem histórico
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Defina suas metas e calibre seu plano com uma autoavaliação
                  rápida ou um Mini-Simulado Diagnóstico (16 questões · 45 min).
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Começar do zero
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* PASSO 2A: Histórico Rápido (Sim, já fiz o ENEM) */}
      {step === 2 && hasPreviousEnem === true && (
        <div className="border border-border rounded-xl bg-card p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight">
              Traga sua última edição do ENEM
            </h1>
            <p className="text-sm text-muted-foreground">
              Cole o texto da Versão Impressa / Vista Pedagógica para extração
              instantânea sem IA, ou preencha as notas manualmente.
            </p>
          </div>

          {/* Colagem rápida */}
          <div className="space-y-2.5 rounded-lg border border-border bg-secondary/20 p-4">
            <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <ClipboardPaste className="w-3.5 h-3.5 text-primary" />
              Colagem rápida da Página do Participante (100% sem IA)
            </label>
            <Textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Cole aqui o texto copiado da tela de resultados do INEP..."
              className="font-mono text-xs bg-background"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!pasteText.trim()}
                onClick={handleExtractPaste}
              >
                Extrair notas automaticamente
              </Button>
              {pasteFeedback && (
                <span className="text-xs text-primary">{pasteFeedback}</span>
              )}
            </div>
          </div>

          {/* Campos manuais compactos */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Ano</label>
                <Input
                  type="number"
                  min={2009}
                  max={2030}
                  value={histYear}
                  onChange={(e) => setHistYear(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">LC</label>
                <Input
                  inputMode="decimal"
                  placeholder="620"
                  value={histLc}
                  onChange={(e) => setHistLc(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">CH</label>
                <Input
                  inputMode="decimal"
                  placeholder="650"
                  value={histCh}
                  onChange={(e) => setHistCh(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">CN</label>
                <Input
                  inputMode="decimal"
                  placeholder="590"
                  value={histCn}
                  onChange={(e) => setHistCn(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">MT</label>
                <Input
                  inputMode="decimal"
                  placeholder="710"
                  value={histMt}
                  onChange={(e) => setHistMt(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Redação</label>
                <Input
                  inputMode="numeric"
                  placeholder="840"
                  value={histEssay}
                  onChange={(e) => setHistEssay(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStep(1)}
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" />
              Voltar
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIncludeHistory(false);
                  setStep(3);
                }}
              >
                Pular lançamento de notas por enquanto
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setIncludeHistory(true);
                  setStep(3);
                }}
              >
                Continuar para metas
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* PASSO DE METAS E ROTINA (Passo 3A se Sim, ou Passo 2B se Não) */}
      {((step === 3 && hasPreviousEnem === true) ||
        (step === 2 && hasPreviousEnem === false)) && (
        <div className="border border-border rounded-xl bg-card p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight">
              Defina seu objetivo e rotina
            </h1>
            <p className="text-sm text-muted-foreground">
              Suas metas por área serão comparadas com seu histórico e simulados
              no Painel.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Curso-alvo
              </label>
              <Input
                placeholder="Ex.: Medicina, Engenharia, Direito"
                value={targetCourse}
                onChange={(e) => setTargetCourse(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Língua Estrangeira no 1º Dia
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["ingles", "espanhol"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setPreferredLanguage(lang)}
                    className={cn(
                      "h-8 rounded-lg border text-xs font-medium transition",
                      preferredLanguage === lang
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-input bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {lang === "ingles" ? "Inglês" : "Espanhol"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Horas semanais */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                Horas semanais de estudo
              </label>
              <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                {weeklyStudyHours}h / semana
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {HOUR_PRESETS.map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => setWeeklyStudyHours(hrs)}
                  className={cn(
                    "px-3 py-1 rounded-md border font-mono text-xs tabular-nums transition",
                    weeklyStudyHours === hrs
                      ? "border-primary bg-primary/15 text-foreground font-medium"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {hrs}h
                </button>
              ))}
              <Input
                type="number"
                min={1}
                max={80}
                value={weeklyStudyHours}
                onChange={(e) =>
                  setWeeklyStudyHours(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-20 font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Metas por área */}
          <div className="space-y-2.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-primary" />
              Metas de nota por área (0 a 1000)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "LC", value: goalLc, set: setGoalLc },
                { label: "CH", value: goalCh, set: setGoalCh },
                { label: "CN", value: goalCn, set: setGoalCn },
                { label: "MT", value: goalMt, set: setGoalMt },
                { label: "Redação", value: goalEssay, set: setGoalEssay },
              ].map((g) => (
                <div key={g.label} className="space-y-1">
                  <span className="text-xs text-muted-foreground">
                    {g.label}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={1000}
                    value={g.value}
                    onChange={(e) => g.set(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStep(hasPreviousEnem ? 2 : 1)}
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" />
              Voltar
            </Button>

            {hasPreviousEnem ? (
              <Button
                type="button"
                disabled={submitting}
                onClick={handleFinishToDashboard}
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-1.5" />
                )}
                {submitting ? "Salvando..." : "Concluir e ir para o Painel"}
              </Button>
            ) : (
              <Button type="button" onClick={() => setStep(3)}>
                Calibrar nível inicial
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* PASSO 3B: Autoavaliação OU Mini-Simulado Diagnóstico (sem histórico) */}
      {step === 3 && hasPreviousEnem === false && (
        <div className="space-y-5">
          {/* Card destacado: Mini-Simulado Diagnóstico */}
          <div className="border border-primary/45 bg-primary/8 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-primary">
                  <Sparkles className="w-3.5 h-3.5" />
                  Recomendado para calibração real
                </div>
                <h2 className="font-serif text-xl font-medium">
                  Mini-Simulado Diagnóstico (16 questões · 45 min)
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
                  4 questões oficiais de cada área (LC em{" "}
                  {preferredLanguage === "ingles" ? "Inglês" : "Espanhol"}, CH,
                  CN e MT). Mapeia seus pontos reais de atenção já no primeiro
                  dia.
                </p>
              </div>
              <Button
                type="button"
                size="lg"
                disabled={startingDiagnostic || submitting}
                onClick={handleFinishAndStartDiagnostic}
                className="shrink-0"
              >
                {startingDiagnostic ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 mr-1.5" />
                )}
                {startingDiagnostic
                  ? "Preparando caderno..."
                  : "Fazer Mini-Simulado Diagnóstico"}
              </Button>
            </div>
          </div>

          {/* Alternativa: Autoavaliação rápida das áreas */}
          <div className="border border-border rounded-xl bg-card p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-medium">
                Ou faça uma autoavaliação rápida agora
              </h2>
              <p className="text-xs text-muted-foreground">
                Indique seu nível atual em cada área para calibrarmos seu Radar
                de Prioridades imediatamente.
              </p>
            </div>

            <div className="space-y-3">
              {AREAS_SELF_ASSESSMENT.map((area) => (
                <div
                  key={area.key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {area.label}
                    </p>
                    <p className="text-xs text-muted-foreground">{area.hint}</p>
                  </div>

                  <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5 shrink-0">
                    {LEVEL_OPTIONS.map((opt) => {
                      const selected = selfAssessment[area.key] === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setSelfAssessment((prev) => ({
                              ...prev,
                              [area.key]: opt.value,
                            }))
                          }
                          className={cn(
                            "px-2.5 py-1 rounded-md text-xs font-medium transition",
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep(2)}
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                Voltar
              </Button>

              <Button
                type="button"
                disabled={submitting || startingDiagnostic}
                onClick={handleFinishToDashboard}
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-1.5" />
                )}
                {submitting ? "Salvando..." : "Salvar e ir para o Painel"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
