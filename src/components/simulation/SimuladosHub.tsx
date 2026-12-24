"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  History,
  PenTool,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { createSimulation } from "@/app/actions/simulation";
import { useWorkspace } from "@/lib/store/workspace-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getBookletTheme,
  normalizeBookletThemeKey,
  type BookletThemeKey,
} from "@/lib/booklet/themes";
import { cn } from "@/lib/utils";

export interface ExamRow {
  id: string;
  year: number;
  application_type: string;
  day: number;
  title: string;
  total_questions: number;
  essay_theme: string | null;
  booklet_theme?: string | null;
}

export interface SimulationSummary {
  id: string;
  mode: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  raw_score: number | null;
  estimated_tri_score: number | null;
  language_choice: string;
  exam_title?: string | null;
}

const ALL_BOOKLET_COLORS: BookletThemeKey[] = [
  "azul",
  "amarelo",
  "branco",
  "rosa",
  "verde",
  "cinza",
];

const YEARS_PER_PAGE = 12;

export function SimuladosHub({
  exams: examsProp,
  history: historyProp,
  defaultLanguage: defaultLanguageProp,
}: {
  exams?: ExamRow[];
  history?: SimulationSummary[];
  defaultLanguage?: "ingles" | "espanhol";
}) {
  const router = useRouter();
  const { data } = useWorkspace();

  const exams = examsProp ?? data.simulados.exams;
  const history = historyProp ?? data.simulados.history;
  const defaultLanguage = defaultLanguageProp ?? data.profile.preferred_language;

  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id ?? "");
  const [bookletColor, setBookletColor] = useState<BookletThemeKey>(() =>
    normalizeBookletThemeKey(
      exams[0]?.booklet_theme,
      exams[0]?.day === 2 ? 2 : 1,
    ),
  );
  const [languageChoice, setLanguageChoice] = useState<"ingles" | "espanhol">(
    defaultLanguage,
  );
  const [essayOrder, setEssayOrder] = useState<"inicio" | "livre" | "fim">("livre");

  const [customAreas, setCustomAreas] = useState<Array<"LC" | "CH" | "CN" | "MT">>([
    "LC",
    "CH",
    "CN",
    "MT",
  ]);
  const [customCount, setCustomCount] = useState(45);
  const [customMinutes, setCustomMinutes] = useState(150);
  const [includeEssay, setIncludeEssay] = useState(false);
  const [essaySource, setEssaySource] = useState<"random" | "inedito" | "oficial">("random");
  const [meioIncludeEssay, setMeioIncludeEssay] = useState(false);
  const [diagIncludeEssay, setDiagIncludeEssay] = useState(false);

  const [officialPage, setOfficialPage] = useState(0);
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedExam = exams.find((e) => e.id === selectedExamId) ?? exams[0] ?? null;

  // Group official exams by year for compact paginated view
  const examsByYear = useMemo(() => {
    const map = new Map<number, ExamRow[]>();
    for (const ex of exams) {
      const list = map.get(ex.year) ?? [];
      list.push(ex);
      map.set(ex.year, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([year, list]) => ({
        year,
        items: list.sort((a, b) => a.day - b.day),
      }));
  }, [exams]);

  const totalOfficialPages = Math.max(
    1,
    Math.ceil(examsByYear.length / YEARS_PER_PAGE),
  );
  const visibleYears = examsByYear.slice(
    officialPage * YEARS_PER_PAGE,
    (officialPage + 1) * YEARS_PER_PAGE,
  );

  const handleStartPreset = async (
    presetKey: string,
    payload: Parameters<typeof createSimulation>[0],
  ) => {
    setStartingKey(presetKey);
    setError(null);
    try {
      const res = await createSimulation({
        ...payload,
        languageChoice,
        bookletTheme: bookletColor,
      });
      router.push(`/simulados/${res.simulationId}?cor=${bookletColor}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao iniciar simulado.");
      setStartingKey(null);
    }
  };

  const handleStartCustom = async () => {
    if (customAreas.length === 0) {
      setError("Selecione ao menos uma área.");
      return;
    }
    await handleStartPreset("custom", {
      mode: "personalizado",
      essayOrder: includeEssay ? essayOrder : "livre",
      languageChoice,
      customAreas,
      customCount,
      customMinutes,
      includeEssay,
      essaySource,
    });
  };

  const handleStartOfficial = async () => {
    if (!selectedExam) return;
    await handleStartPreset("official", {
      mode: selectedExam.day === 1 ? "oficial_dia1" : "oficial_dia2",
      examId: selectedExam.id,
      essayOrder,
      languageChoice,
    });
  };

  const toggleArea = (a: "LC" | "CH" | "CN" | "MT") => {
    setCustomAreas((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
    );
  };

  const getModeLabel = (s: SimulationSummary) => {
    if (s.exam_title) return s.exam_title;
    if (s.mode === "diagnostico") return "Diagnóstico Rápido (16 questões)";
    return "Simulado Personalizado";
  };

  const isBusy = startingKey !== null;

  return (
    <div className="h-full flex flex-col gap-3 overflow-hidden">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-medium text-foreground leading-tight">
            Simulados ENEM
          </h1>
          <p className="text-xs text-muted-foreground">
            Caderno oficial paginado com folha A4, marca-texto, anotações e correção TRI.
          </p>
        </div>

        {error && (
          <p className="text-xs text-destructive border border-destructive/40 rounded-lg px-3 py-1.5 bg-destructive/10">
            {error}
          </p>
        )}
      </div>

      <Tabs
        defaultValue="personalizado"
        className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden"
      >
        <TabsList className="shrink-0 w-fit">
          <TabsTrigger value="personalizado" className="gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Simulado Personalizado
          </TabsTrigger>
          <TabsTrigger value="oficial" className="gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            Cadernos Oficiais (2009–2026)
          </TabsTrigger>
          <TabsTrigger value="historico" className="gap-1.5">
            <History className="w-3.5 h-3.5" />
            Histórico ({history.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: SIMULADO PERSONALIZADO (DEFAULT) */}
        <TabsContent
          value="personalizado"
          className="flex-1 min-h-0 overflow-y-auto folio-scroll pr-1 space-y-3"
        >
          {/* 4 One-Click Presets (typographic, clear composition) */}
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            <div className="border border-border hover:border-primary/50 rounded-lg p-3.5 bg-card transition-colors flex flex-col justify-between gap-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-primary font-semibold">
                    Dia 1 Completo · 5h30
                  </span>
                  <PenTool className="w-3.5 h-3.5 text-primary shrink-0" />
                </div>
                <div className="font-serif text-base font-medium text-foreground">
                  {startingKey === "dia1" ? "Gerando caderno..." : "Linguagens, Humanas & Redação"}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  5 {languageChoice === "ingles" ? "Inglês" : "Espanhol"} + 40 LC + 45 CH + Proposta (330 min)
                </p>
                <div className="pt-1">
                  <label className="sr-only" htmlFor="dia1-essay-source">
                    Origem do tema da redação
                  </label>
                  <select
                    id="dia1-essay-source"
                    value={essaySource}
                    onChange={(e) =>
                      setEssaySource(e.target.value as "random" | "inedito" | "oficial")
                    }
                    disabled={isBusy}
                    className="w-full h-7 rounded-md border border-border bg-background px-2 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="random">Aleatória (Oficial + Tendência 2027)</option>
                    <option value="inedito">Tema Inédito 2027</option>
                    <option value="oficial">Tema Oficial</option>
                  </select>
                </div>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  handleStartPreset("dia1", {
                    mode: "personalizado",
                    presetType: "dia1_completo",
                    customAreas: ["LC", "CH"],
                    customCount: 90,
                    customMinutes: 330,
                    includeEssay: true,
                    essaySource,
                    essayOrder,
                    languageChoice,
                  })
                }
                className="flex items-center text-xs font-medium text-primary hover:underline disabled:opacity-60 text-left"
              >
                Iniciar Dia 1
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>

            <div className="border border-border hover:border-primary/50 rounded-lg p-3.5 bg-card transition-colors flex flex-col justify-between gap-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-primary font-semibold">
                    Dia 2 Completo · 5h00
                  </span>
                  <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                </div>
                <div className="font-serif text-base font-medium text-foreground">
                  {startingKey === "dia2" ? "Gerando caderno..." : "Natureza & Matemática"}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  45 Ciências da Natureza + 45 Matemática · 90 questões inéditas (300 min)
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  handleStartPreset("dia2", {
                    mode: "personalizado",
                    presetType: "dia2_completo",
                    customAreas: ["CN", "MT"],
                    customCount: 90,
                    customMinutes: 300,
                    includeEssay: false,
                    essayOrder: "livre",
                    languageChoice,
                  })
                }
                className="flex items-center text-xs font-medium text-primary hover:underline disabled:opacity-60 text-left"
              >
                Iniciar Dia 2
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>

            <div className="border border-border hover:border-primary/50 rounded-lg p-3.5 bg-card transition-colors flex flex-col justify-between gap-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-primary font-semibold">
                    Meio Simulado · 2h30
                  </span>
                  <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                </div>
                <div className="font-serif text-base font-medium text-foreground">
                  {startingKey === "meio" ? "Gerando caderno..." : "45 Questões (4 Áreas)"}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  ~11q por área (LC, CH, CN, MT) · 150 min
                </p>
                <button
                  type="button"
                  onClick={() => setMeioIncludeEssay((v) => !v)}
                  className={cn(
                    "mt-1 h-6 px-2 rounded border text-[10px] font-medium inline-flex items-center gap-1 transition-colors",
                    meioIncludeEssay
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  <PenTool className="w-2.5 h-2.5" />
                  {meioIncludeEssay ? "Com Redação" : "Sem Redação"}
                </button>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  handleStartPreset("meio", {
                    mode: "personalizado",
                    presetType: "meio_simulado",
                    customAreas: ["LC", "CH", "CN", "MT"],
                    customCount: 45,
                    customMinutes: 150,
                    includeEssay: meioIncludeEssay,
                    essaySource,
                    essayOrder: meioIncludeEssay ? essayOrder : "livre",
                    languageChoice,
                  })
                }
                className="flex items-center text-xs font-medium text-primary hover:underline disabled:opacity-60 text-left"
              >
                Iniciar Meio Simulado
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>

            <div className="border border-primary/40 hover:border-primary rounded-lg p-3.5 bg-primary/5 transition-colors flex flex-col justify-between gap-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-primary font-semibold">
                    Diagnóstico Rápido · 45min
                  </span>
                  <Compass className="w-3.5 h-3.5 text-primary shrink-0" />
                </div>
                <div className="font-serif text-base font-medium text-foreground">
                  {startingKey === "diagnostico"
                    ? "Montando diagnóstico..."
                    : "Calibração TRI (16q)"}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  4 LC + 4 CH + 4 CN + 4 MT · Nivelamento inicial
                </p>
                <button
                  type="button"
                  onClick={() => setDiagIncludeEssay((v) => !v)}
                  className={cn(
                    "mt-1 h-6 px-2 rounded border text-[10px] font-medium inline-flex items-center gap-1 transition-colors",
                    diagIncludeEssay
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  <PenTool className="w-2.5 h-2.5" />
                  {diagIncludeEssay ? "Com Redação" : "Sem Redação"}
                </button>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  handleStartPreset("diagnostico", {
                    mode: "diagnostico",
                    includeEssay: diagIncludeEssay,
                    essaySource,
                    essayOrder: diagIncludeEssay ? essayOrder : "livre",
                    languageChoice,
                  })
                }
                className="flex items-center text-xs font-medium text-primary hover:underline disabled:opacity-60 text-left"
              >
                Iniciar Diagnóstico
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>
          </div>

          {/* Custom Builder */}
          <div className="border border-border rounded-lg p-4 bg-card grid lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <h2 className="font-serif text-base font-medium text-foreground">
                  Montar Caderno Personalizado (Questões Inéditas 2009–2026)
                </h2>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Áreas do Conhecimento
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: "LC", label: "Linguagens" },
                      { id: "CH", label: "Humanas" },
                      { id: "CN", label: "Natureza" },
                      { id: "MT", label: "Matemática" },
                    ] as const
                  ).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleArea(a.id)}
                      className={cn(
                        "h-8 px-3 rounded-lg border text-xs font-medium transition-colors",
                        customAreas.includes(a.id)
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">
                      Questões
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {customCount} q.
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={5}
                    value={customCount}
                    onChange={(e) => setCustomCount(Number(e.target.value))}
                    className="w-full accent-[var(--primary)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">
                      Duração
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {customMinutes} min
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={330}
                    step={10}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(Number(e.target.value))}
                    className="w-full accent-[var(--primary)]"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3 border-t lg:border-t-0 lg:border-l border-border pt-3 lg:pt-0 lg:pl-4">
              {/* Booklet Color */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Cor do Caderno
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_BOOKLET_COLORS.map((colorKey) => {
                    const cfg = getBookletTheme(colorKey, 1);
                    const active = bookletColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setBookletColor(colorKey)}
                        className={cn(
                          "h-8 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors",
                          active
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: cfg.swatchHex }}
                        />
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Language & Essay */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Língua Estrangeira
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {(["ingles", "espanhol"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguageChoice(lang)}
                        className={cn(
                          "h-8 rounded-lg border text-xs font-medium transition-colors",
                          languageChoice === lang
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {lang === "ingles" ? "Inglês" : "Espanhol"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Proposta de Redação
                  </label>
                  <button
                    type="button"
                    onClick={() => setIncludeEssay((v) => !v)}
                    className={cn(
                      "w-full h-8 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5",
                      includeEssay
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <PenTool className="w-3 h-3" />
                    {includeEssay ? "Com Redação" : "Sem Redação"}
                  </button>
                </div>
              </div>

              {includeEssay && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Ordem da Redação
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "inicio", label: "No início" },
                        { id: "livre", label: "Livre" },
                        { id: "fim", label: "No final" },
                      ] as const
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setEssayOrder(o.id)}
                        className={cn(
                          "h-8 rounded-lg border text-xs font-medium transition-colors",
                          essayOrder === o.id
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={handleStartCustom}
                disabled={isBusy}
              >
                {startingKey === "custom"
                  ? "Gerando caderno..."
                  : "Iniciar Simulado Personalizado"}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: CADERNOS OFICIAIS (2009–2026) */}
        <TabsContent
          value="oficial"
          className="flex-1 min-h-0 grid lg:grid-cols-12 gap-4 items-stretch overflow-hidden"
        >
          <div className="lg:col-span-8 border border-border rounded-lg p-4 bg-card flex flex-col justify-between gap-3 overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <h2 className="font-serif text-base sm:text-lg font-medium text-foreground">
                Cadernos Oficiais (2009–2026)
              </h2>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={officialPage === 0}
                  onClick={() => setOfficialPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="font-mono text-xs text-muted-foreground px-1">
                  {officialPage + 1}/{totalOfficialPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={officialPage + 1 >= totalOfficialPages}
                  onClick={() =>
                    setOfficialPage((p) => Math.min(totalOfficialPages - 1, p + 1))
                  }
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto folio-scroll grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5 content-start">
              {visibleYears.map(({ year, items }) => (
                <div
                  key={year}
                  className="border border-border rounded-lg p-3 bg-background/50 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-foreground">
                      ENEM {year}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground uppercase">
                      {items[0]?.application_type ?? "regular"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((ex) => {
                      const active = ex.id === selectedExam?.id;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => {
                            setSelectedExamId(ex.id);
                            setBookletColor(
                              normalizeBookletThemeKey(
                                ex.booklet_theme,
                                ex.day === 2 ? 2 : 1,
                              ),
                            );
                          }}
                          className={cn(
                            "flex-1 min-w-[96px] h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-1.5 transition-colors",
                            active
                              ? "border-primary bg-primary/15 text-foreground"
                              : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <span>Dia {ex.day}</span>
                          <span className="font-mono text-[10px] opacity-80">
                            {ex.total_questions}q
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {items.find((i) => i.day === 1)?.essay_theme && (
                    <p className="text-[11px] text-muted-foreground line-clamp-1">
                      Redação: {items.find((i) => i.day === 1)?.essay_theme}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 border border-border rounded-lg p-4 bg-card flex flex-col justify-between gap-3 overflow-y-auto folio-scroll">
            <div className="space-y-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-primary">
                  Caderno Selecionado
                </p>
                <h3 className="font-serif text-lg font-medium text-foreground">
                  {selectedExam ? selectedExam.title : "Selecione uma prova"}
                </h3>
                {selectedExam?.essay_theme && (
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    Tema: {selectedExam.essay_theme}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Cor do Caderno Oficial
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_BOOKLET_COLORS.map((colorKey) => {
                    const cfg = getBookletTheme(
                      colorKey,
                      selectedExam?.day === 2 ? 2 : 1,
                    );
                    const active = bookletColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setBookletColor(colorKey)}
                        className={cn(
                          "h-8 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors",
                          active
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: cfg.swatchHex }}
                        />
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedExam?.day === 1 && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Língua Estrangeira (01–05)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["ingles", "espanhol"] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setLanguageChoice(lang)}
                          className={cn(
                            "h-8 rounded-lg border text-xs font-medium transition-colors",
                            languageChoice === lang
                              ? "border-primary bg-primary/15 text-foreground"
                              : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {lang === "ingles" ? "Inglês" : "Espanhol"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Ordem da Redação
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "inicio", label: "No início" },
                          { id: "livre", label: "Livre" },
                          { id: "fim", label: "No final" },
                        ] as const
                      ).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setEssayOrder(o.id)}
                          className={cn(
                            "h-8 rounded-lg border text-xs font-medium transition-colors",
                            essayOrder === o.id
                              ? "border-primary bg-primary/15 text-foreground"
                              : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={!selectedExam || isBusy}
              onClick={handleStartOfficial}
            >
              {startingKey === "official"
                ? "Preparando caderno..."
                : "Iniciar Simulado Oficial"}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </TabsContent>

        {/* TAB 3: HISTÓRICO */}
        <TabsContent
          value="historico"
          className="flex-1 min-h-0 overflow-y-auto folio-scroll space-y-2 pr-1"
        >
          {history.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg p-8 text-center text-sm text-muted-foreground">
              Nenhum simulado realizado ainda.
            </div>
          ) : (
            history.map((s) => (
              <div
                key={s.id}
                className="border border-border rounded-lg p-3.5 bg-card flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-medium text-sm text-foreground truncate">
                    {getModeLabel(s)}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {new Date(s.started_at).toLocaleDateString("pt-BR")} ·{" "}
                    {s.status === "completed" ? "Finalizado" : "Em andamento"}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {s.status === "completed" && (
                    <div className="text-right font-mono text-xs">
                      <div className="text-foreground">Acertos: {s.raw_score ?? 0}</div>
                      {s.estimated_tri_score !== null && (
                        <div className="text-primary font-semibold">
                          TRI ~{s.estimated_tri_score}
                        </div>
                      )}
                    </div>
                  )}
                  <Link
                    href={`/simulados/${s.id}`}
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    {s.status === "completed" ? "Ver Resultado" : "Retomar"}
                  </Link>
                </div>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
