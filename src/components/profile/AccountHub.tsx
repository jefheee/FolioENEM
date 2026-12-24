"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Compass,
  GraduationCap,
  History,
  Keyboard,
  Loader2,
  LogOut,
  Moon,
  Settings,
  SlidersHorizontal,
  Sun,
  User,
} from "lucide-react";
import { updateProfile } from "@/app/actions/profile";
import { AdmissionWorkspace } from "@/components/admission/AdmissionWorkspace";
import { InepGuideWorkspace } from "@/components/guide/InepGuideWorkspace";
import { HistoryWorkspace } from "@/components/history/HistoryWorkspace";
import { useFolioTheme } from "@/components/shared/ThemeProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/lib/store/workspace-store";
import { createClient } from "@/lib/supabase/client";
import { computeCourseWeightsFromCutoffs } from "@/lib/workspace/course-weights";
import type {
  AccountSubTab,
  MainBottleneck,
  QuotaProfile,
} from "@/lib/workspace/types";
import { cn } from "@/lib/utils";

const TABS: Array<{
  id: AccountSubTab;
  label: string;
  icon: typeof User;
}> = [
  { id: "profile", label: "Perfil & Metas", icon: User },
  { id: "history", label: "Histórico ENEM", icon: History },
  { id: "admission", label: "Ingresso & Cortes", icon: GraduationCap },
  { id: "guide", label: "Guia INEP", icon: Compass },
  { id: "preferences", label: "Preferências", icon: Settings },
];

const UF_OPTIONS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const BOTTLENECK_LABELS: Record<MainBottleneck, string> = {
  base_teorica: "Base teórica",
  tempo: "Gestão de tempo",
  interpretacao: "Interpretação",
  redacao: "Redação INEP",
};

const KEYBOARD_SHORTCUTS = [
  { keys: "1 – 5", desc: "Selecionar alternativa A–E na questão ou caderno" },
  { keys: "← / →", desc: "Folhear páginas ou navegar entre questões" },
  { keys: "F", desc: "Alternar Modo Foco durante a prática" },
  { keys: "R", desc: "Marcar/desmarcar revisão TRI" },
];

export function AccountHub() {
  const router = useRouter();
  const {
    data,
    accountTab,
    navigate,
    patchProfile,
    setOnboardingOpen,
  } = useWorkspace();
  const { theme, setTheme } = useFolioTheme();

  const { profile, account, simulados, essay } = data;

  // Profile form state
  const [fullName, setFullName] = useState(profile.full_name || data.user.name);
  const [handle, setHandle] = useState(profile.handle ?? "");
  const [targetCourse, setTargetCourse] = useState(profile.target_course ?? "");
  const [targetUf, setTargetUf] = useState(profile.target_uf || "SC");
  const [targetExamYear, setTargetExamYear] = useState(profile.target_exam_year || 2026);
  const [preferredLanguage, setPreferredLanguage] = useState<"ingles" | "espanhol">(
    profile.preferred_language ?? "ingles",
  );
  const [dailyGoalQuestions, setDailyGoalQuestions] = useState(
    profile.daily_goal_questions || 20,
  );
  const [weeklyStudyHours, setWeeklyStudyHours] = useState(
    profile.weekly_study_hours || 10,
  );
  const [studyDaysPerWeek, setStudyDaysPerWeek] = useState(
    profile.study_days_per_week || 5,
  );
  const [mainBottleneck, setMainBottleneck] = useState<MainBottleneck>(
    profile.main_bottleneck ?? "base_teorica",
  );
  const [goalLc, setGoalLc] = useState(String(profile.target_score_lc ?? 700));
  const [goalCh, setGoalCh] = useState(String(profile.target_score_ch ?? 700));
  const [goalCn, setGoalCn] = useState(String(profile.target_score_cn ?? 700));
  const [goalMt, setGoalMt] = useState(String(profile.target_score_mt ?? 750));
  const [goalEssay, setGoalEssay] = useState(String(profile.target_score_essay ?? 900));
  const [quotaProfile, setQuotaProfile] = useState<QuotaProfile>(
    profile.quota_profile_json ?? {},
  );
  const [showCourseSuggestions, setShowCourseSuggestions] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const uniqueCourseNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of account.cutoffCourses) {
      if (c.course_name) set.add(c.course_name.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [account.cutoffCourses]);

  const filteredCourseNames = useMemo(() => {
    const q = targetCourse.trim().toLowerCase();
    if (!q) return uniqueCourseNames.slice(0, 8);
    return uniqueCourseNames
      .filter((c) => c.toLowerCase().includes(q))
      .slice(0, 8);
  }, [uniqueCourseNames, targetCourse]);

  const computedWeights = useMemo(
    () =>
      computeCourseWeightsFromCutoffs(
        account.cutoffCourses,
        targetCourse,
        targetUf,
      ),
    [account.cutoffCourses, targetCourse, targetUf],
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSaved(false);
    setProfileError(null);
    try {
      const parseScore = (val: string) => {
        const n = Number(val.replace(",", "."));
        return Number.isFinite(n) && val.trim() !== ""
          ? Math.min(1000, Math.max(0, n))
          : null;
      };

      const payload = {
        fullName: fullName.trim() || data.user.name,
        handle: handle.trim() || undefined,
        targetCourse: targetCourse.trim() || null,
        targetUf: targetUf.toUpperCase(),
        targetExamYear: Number(targetExamYear) || 2026,
        preferredLanguage,
        themePreference: theme,
        dailyGoalQuestions: Math.max(5, Math.min(180, Number(dailyGoalQuestions) || 20)),
        weeklyStudyHours: Math.max(1, Math.min(100, Number(weeklyStudyHours) || 10)),
        studyDaysPerWeek: Math.max(1, Math.min(7, Number(studyDaysPerWeek) || 5)),
        mainBottleneck,
        quotaProfile,
        courseWeights: computedWeights,
        targetScoreLc: parseScore(goalLc),
        targetScoreCh: parseScore(goalCh),
        targetScoreCn: parseScore(goalCn),
        targetScoreMt: parseScore(goalMt),
        targetScoreEssay: parseScore(goalEssay) !== null ? Math.round(parseScore(goalEssay)!) : null,
      };

      await updateProfile(payload);
      patchProfile({
        full_name: payload.fullName,
        handle: payload.handle ?? profile.handle,
        target_course: payload.targetCourse,
        target_uf: payload.targetUf,
        target_exam_year: payload.targetExamYear,
        preferred_language: payload.preferredLanguage,
        daily_goal_questions: payload.dailyGoalQuestions,
        weekly_study_hours: payload.weeklyStudyHours,
        study_days_per_week: payload.studyDaysPerWeek,
        main_bottleneck: payload.mainBottleneck,
        quota_profile_json: payload.quotaProfile,
        course_weights_json: payload.courseWeights,
        target_score_lc: payload.targetScoreLc,
        target_score_ch: payload.targetScoreCh,
        target_score_cn: payload.targetScoreCn,
        target_score_mt: payload.targetScoreMt,
        target_score_essay: payload.targetScoreEssay,
      });
      setProfileSaved(true);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Erro ao salvar perfil.",
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  // Mappings for AdmissionWorkspace
  const officialHistoryOptions = useMemo(
    () =>
      account.examHistory
        .filter(
          (h) =>
            h.lc_score !== null &&
            h.ch_score !== null &&
            h.cn_score !== null &&
            h.mt_score !== null &&
            h.essay_score !== null,
        )
        .map((h) => ({
          id: h.id,
          year: h.year,
          lc: Number(h.lc_score),
          ch: Number(h.ch_score),
          cn: Number(h.cn_score),
          mt: Number(h.mt_score),
          essay: Number(h.essay_score),
        })),
    [account.examHistory],
  );

  const simulationOptions = useMemo(
    () =>
      simulados.history.map((s) => ({
        id: s.id,
        mode: s.mode,
        estimatedTriScore: s.estimated_tri_score,
        finishedAt: s.finished_at,
        examTitle: s.exam_title ?? "Simulado FólioENEM",
      })),
    [simulados.history],
  );

  const gradedEssayOptions = useMemo(
    () =>
      essay.savedEssays
        .filter((e) => e.total_score !== null)
        .map((e) => ({
          id: e.id,
          theme: e.theme_title || "Redação Livre",
          totalScore: Number(e.total_score),
          createdAt: e.created_at,
        })),
    [essay.savedEssays],
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header fixo com 5 abas */}
      <header className="shrink-0 border-b border-border bg-card/60 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 pb-0 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-heading text-lg sm:text-xl font-semibold text-foreground">
                Conta &amp; Estratégia
              </h1>
              <p className="text-xs text-muted-foreground">
                {data.user.email ?? data.user.name}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOnboardingOpen(true)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Assistente de Diagnóstico
            </Button>
          </div>

          <nav
            role="tablist"
            aria-label="Seções da conta"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = accountTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigate("account", tab.id)}
                  className={cn(
                    "inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-colors",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Conteúdo rolável da aba ativa */}
      <div className="flex-1 min-h-0 overflow-y-auto folio-scroll">
        <div className="max-w-7xl mx-auto p-4 sm:p-6">
          {/* ABA 1: Perfil & Metas */}
          {accountTab === "profile" && (
            <form
              onSubmit={handleSaveProfile}
              className="max-w-3xl space-y-6 rounded-xl border border-border bg-card p-5 sm:p-6"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Nome completo
                  </label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Apelido (handle)
                  </label>
                  <Input
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="seu_handle"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-12 gap-4">
                <div className="sm:col-span-7 relative space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Curso-alvo
                  </label>
                  <Input
                    value={targetCourse}
                    onFocus={() => setShowCourseSuggestions(true)}
                    onBlur={() =>
                      setTimeout(() => setShowCourseSuggestions(false), 150)
                    }
                    onChange={(e) => {
                      setTargetCourse(e.target.value);
                      setShowCourseSuggestions(true);
                    }}
                    placeholder="Ex.: Medicina, Engenharia de Software..."
                  />
                  {showCourseSuggestions && filteredCourseNames.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 top-full mt-1 rounded-xl border border-border bg-popover shadow-lg max-h-44 overflow-y-auto p-1">
                      {filteredCourseNames.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setTargetCourse(name);
                            setShowCourseSuggestions(false);
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-muted transition-colors"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    UF
                  </label>
                  <select
                    value={targetUf}
                    onChange={(e) => setTargetUf(e.target.value)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    {UF_OPTIONS.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Ano do ENEM
                  </label>
                  <Input
                    type="number"
                    min={2026}
                    max={2035}
                    value={targetExamYear}
                    onChange={(e) => setTargetExamYear(Number(e.target.value) || 2026)}
                  />
                </div>
              </div>

              {computedWeights && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      Pesos do curso ({computedWeights.institutionSample ?? "Média catálogo"})
                    </span>
                    {computedWeights.referenceCutoff && (
                      <span className="font-mono text-primary">
                        Corte ref.: {computedWeights.referenceCutoff}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-2 text-center font-mono text-xs">
                    {[
                      { k: "LC", v: computedWeights.lc },
                      { k: "CH", v: computedWeights.ch },
                      { k: "CN", v: computedWeights.cn },
                      { k: "MT", v: computedWeights.mt },
                      { k: "RED", v: computedWeights.essay },
                    ].map((w) => (
                      <div key={w.k} className="rounded-lg border border-border bg-card py-1.5">
                        <div className="text-[10px] text-muted-foreground">{w.k}</div>
                        <div className="font-semibold">{w.v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rotina & Língua & Gargalo */}
              <div className="grid sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Língua Estrangeira
                  </label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) =>
                      setPreferredLanguage(e.target.value as "ingles" | "espanhol")
                    }
                    className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="ingles">Inglês</option>
                    <option value="espanhol">Espanhol</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Meta diária (questões)
                  </label>
                  <Input
                    type="number"
                    min={5}
                    max={180}
                    value={dailyGoalQuestions}
                    onChange={(e) => setDailyGoalQuestions(Number(e.target.value) || 20)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Dias / semana
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={7}
                    value={studyDaysPerWeek}
                    onChange={(e) => setStudyDaysPerWeek(Number(e.target.value) || 5)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Horas / semana
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={weeklyStudyHours}
                    onChange={(e) => setWeeklyStudyHours(Number(e.target.value) || 10)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Maior gargalo atual
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(Object.keys(BOTTLENECK_LABELS) as MainBottleneck[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMainBottleneck(key)}
                      className={cn(
                        "px-3 py-2 rounded-lg border text-xs font-medium transition-colors",
                        mainBottleneck === key
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {BOTTLENECK_LABELS[key]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Metas por área */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Metas de nota por área
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: "LC", val: goalLc, set: setGoalLc },
                    { label: "CH", val: goalCh, set: setGoalCh },
                    { label: "CN", val: goalCn, set: setGoalCn },
                    { label: "MT", val: goalMt, set: setGoalMt },
                    { label: "Redação", val: goalEssay, set: setGoalEssay },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {item.label}
                      </span>
                      <Input
                        value={item.val}
                        onChange={(e) => item.set(e.target.value)}
                        className="font-mono text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Cotas */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Perfil de cotas (usado no Simulador de Ingresso)
                </label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { key: "escolaPublica", label: "Escola Pública" },
                      { key: "baixaRenda", label: "Baixa Renda (≤ 1 SM)" },
                      { key: "ppi", label: "PPI / Quilombola" },
                      { key: "pcd", label: "PcD" },
                      { key: "scResident", label: "Residente em SC" },
                    ] as const
                  ).map((q) => {
                    const active = Boolean(quotaProfile[q.key]);
                    return (
                      <button
                        key={q.key}
                        type="button"
                        onClick={() =>
                          setQuotaProfile((prev) => ({
                            ...prev,
                            [q.key]: !prev[q.key],
                          }))
                        }
                        className={cn(
                          "px-3 py-1.5 rounded-lg border text-xs transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-foreground font-medium"
                            : "border-border bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {q.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {profileError && (
                <p className="text-xs text-destructive">{profileError}</p>
              )}

              <div className="flex items-center gap-3 pt-2 border-t border-border">
                <Button type="submit" size="lg" disabled={savingProfile}>
                  {savingProfile ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    "Salvar Alterações"
                  )}
                </Button>
                {profileSaved && (
                  <span className="inline-flex items-center gap-1 text-xs text-primary font-medium">
                    <Check className="w-4 h-4" />
                    Perfil atualizado
                  </span>
                )}
              </div>
            </form>
          )}

          {/* ABA 2: Histórico ENEM */}
          {accountTab === "history" && (
            <HistoryWorkspace
              initialHistory={account.examHistory}
              goals={{
                targetCourse: profile.target_course,
                lc: profile.target_score_lc,
                ch: profile.target_score_ch,
                cn: profile.target_score_cn,
                mt: profile.target_score_mt,
                essay: profile.target_score_essay,
              }}
              preferredLanguage={profile.preferred_language}
              aiEnabled={data.aiEnabled}
            />
          )}

          {/* ABA 3: Ingresso & Cortes */}
          {accountTab === "admission" && (
            <AdmissionWorkspace
              courses={account.cutoffCourses}
              pathways={account.admissionPathways}
              officialHistory={officialHistoryOptions}
              simulations={simulationOptions}
              gradedEssays={gradedEssayOptions}
              targetCourse={profile.target_course}
              targetUf={profile.target_uf}
              initialQuotaProfile={profile.quota_profile_json}
            />
          )}

          {/* ABA 4: Guia INEP */}
          {accountTab === "guide" && (
            <InepGuideWorkspace items={account.inepInfo} />
          )}

          {/* ABA 5: Preferências */}
          {accountTab === "preferences" && (
            <div className="max-w-2xl space-y-6">
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <h2 className="font-heading text-base font-semibold">
                  Aparência do FólioENEM
                </h2>
                <p className="text-xs text-muted-foreground">
                  Alterne entre o modo escuro (Blackout) e o modo claro editorial
                  (Papel Oficial).
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    className={cn(
                      "flex items-center gap-3 p-4 rounded-xl border text-left transition-colors",
                      theme === "dark"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Moon className="w-4 h-4 text-primary shrink-0" />
                    <div>
                      <div className="text-sm font-medium">Modo Blackout</div>
                      <div className="text-xs text-muted-foreground">
                        Conforto noturno
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTheme("paper")}
                    className={cn(
                      "flex items-center gap-3 p-4 rounded-xl border text-left transition-colors",
                      theme === "paper"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Sun className="w-4 h-4 text-primary shrink-0" />
                    <div>
                      <div className="text-sm font-medium">Modo Papel</div>
                      <div className="text-xs text-muted-foreground">
                        Leitura estilo caderno
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Keyboard className="w-4 h-4 text-primary" />
                  <h2 className="font-heading text-base font-semibold">
                    Atalhos de Teclado
                  </h2>
                </div>
                <div className="divide-y divide-border">
                  {KEYBOARD_SHORTCUTS.map((sc) => (
                    <div
                      key={sc.keys}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-muted-foreground">{sc.desc}</span>
                      <kbd className="font-mono px-2 py-0.5 rounded border border-border bg-secondary text-foreground shrink-0">
                        {sc.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-destructive/30 bg-card p-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-heading text-base font-semibold">
                    Sessão da Conta
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Conectado como {data.user.email ?? data.user.name}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="md"
                  disabled={signingOut}
                  onClick={handleSignOut}
                >
                  <LogOut className="w-4 h-4" />
                  {signingOut ? "Saindo..." : "Sair"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
