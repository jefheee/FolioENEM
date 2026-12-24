"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, FileText, SlidersHorizontal } from "lucide-react";
import { createSimulation } from "@/app/actions/simulation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export interface ExamRow {
  id: string;
  year: number;
  application_type: string;
  day: number;
  title: string;
  total_questions: number;
  essay_theme: string | null;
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

export function SimuladosHub({
  exams,
  history,
  defaultLanguage,
}: {
  exams: ExamRow[];
  history: SimulationSummary[];
  defaultLanguage: "ingles" | "espanhol";
}) {
  const router = useRouter();
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id ?? "");
  const [languageChoice, setLanguageChoice] = useState<"ingles" | "espanhol">(defaultLanguage);
  const [essayOrder, setEssayOrder] = useState<"inicio" | "livre" | "fim">("livre");

  const [customAreas, setCustomAreas] = useState<Array<"LC" | "CH" | "CN" | "MT">>(["CN", "MT"]);
  const [customCount, setCustomCount] = useState(30);
  const [customMinutes, setCustomMinutes] = useState(90);

  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedExam = exams.find((e) => e.id === selectedExamId) ?? null;

  const startOfficial = async () => {
    if (!selectedExam) return;
    setStarting(true);
    setError(null);
    try {
      const res = await createSimulation({
        mode: selectedExam.day === 1 ? "oficial_dia1" : "oficial_dia2",
        examId: selectedExam.id,
        essayOrder,
        languageChoice,
      });
      router.push(`/simulados/${res.simulationId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao iniciar simulado.");
      setStarting(false);
    }
  };

  const startCustom = async () => {
    if (customAreas.length === 0) {
      setError("Selecione ao menos uma área.");
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const res = await createSimulation({
        mode: "personalizado",
        essayOrder: "livre",
        languageChoice,
        customAreas,
        customCount,
        customMinutes,
      });
      router.push(`/simulados/${res.simulationId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao iniciar simulado.");
      setStarting(false);
    }
  };

  const toggleArea = (a: "LC" | "CH" | "CN" | "MT") => {
    setCustomAreas((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
    );
  };

  return (
    <div className="space-y-8">
      <Tabs defaultValue="oficial" className="space-y-6">
        <TabsList>
          <TabsTrigger value="oficial">Provas Oficiais (Dia 1 / Dia 2)</TabsTrigger>
          <TabsTrigger value="personalizado">Simulado Personalizado</TabsTrigger>
          <TabsTrigger value="historico">Histórico ({history.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="oficial" className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 border border-border rounded-lg p-5 bg-card space-y-3">
            <h2 className="font-serif text-xl font-medium">
              Escolha o Caderno Oficial (2009–2026)
            </h2>
            <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
              {exams.map((ex) => {
                const active = ex.id === selectedExamId;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setSelectedExamId(ex.id)}
                    className={cn(
                      "w-full text-left border rounded-md p-3.5 transition flex items-center justify-between gap-3",
                      active
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background/40 hover:border-muted-foreground/50",
                    )}
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-sm">{ex.title}</div>
                      {ex.essay_theme && (
                        <div className="text-xs text-muted-foreground line-clamp-1">
                          Redação: {ex.essay_theme}
                        </div>
                      )}
                    </div>
                    <div className="text-right font-mono text-xs text-muted-foreground shrink-0">
                      <div>{ex.total_questions} q.</div>
                      <div>{ex.day === 1 ? "5h30" : "5h00"}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 border border-border rounded-lg p-5 bg-card space-y-5">
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-wider text-primary">
                Configuração da Aplicação
              </p>
              <h3 className="font-serif text-xl font-medium">
                {selectedExam ? selectedExam.title : "Selecione uma prova"}
              </h3>
            </div>

            {selectedExam?.day === 1 && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Língua Estrangeira (Questões 01–05)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["ingles", "espanhol"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguageChoice(lang)}
                        className={cn(
                          "py-2 rounded border text-xs font-medium capitalize",
                          languageChoice === lang
                            ? "border-primary bg-primary/15"
                            : "border-border text-muted-foreground",
                        )}
                      >
                        {lang === "ingles" ? "Inglês" : "Espanhol"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Estratégia da Redação
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "inicio", label: "No início" },
                        { id: "livre", label: "Alternar livre" },
                        { id: "fim", label: "No final" },
                      ] as const
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setEssayOrder(o.id)}
                        className={cn(
                          "py-2 rounded border text-xs font-medium",
                          essayOrder === o.id
                            ? "border-primary bg-primary/15"
                            : "border-border text-muted-foreground",
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="border-t border-border pt-4 space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-primary" />
                Diagramação em 2 colunas + Cartão-Resposta lateral
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-primary" />
                Cronômetro oficial ({selectedExam?.day === 1 ? "5h30" : "5h00"}) com auto-save
              </div>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <Button
              type="button"
              className="w-full"
              disabled={!selectedExam || starting}
              onClick={startOfficial}
            >
              {starting ? "Preparando caderno..." : "Iniciar Simulado Oficial"}
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="personalizado">
          <div className="max-w-2xl border border-border rounded-lg p-6 bg-card space-y-5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-primary" />
              <h2 className="font-serif text-xl font-medium">
                Montar Simulado Personalizado
              </h2>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">Áreas</label>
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
                      "py-2 px-3 rounded border text-xs font-medium",
                      customAreas.includes(a.id)
                        ? "border-primary bg-primary/15"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Quantidade de questões ({customCount})
                </label>
                <input
                  type="range"
                  min={10}
                  max={90}
                  step={5}
                  value={customCount}
                  onChange={(e) => setCustomCount(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Tempo máximo ({customMinutes} min)
                </label>
                <input
                  type="range"
                  min={20}
                  max={330}
                  step={10}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <Button type="button" onClick={startCustom} disabled={starting}>
              {starting ? "Gerando caderno..." : "Iniciar Simulado Personalizado"}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="historico" className="space-y-3">
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8">
              Nenhum simulado realizado ainda.
            </p>
          ) : (
            history.map((s) => (
              <div
                key={s.id}
                className="border border-border rounded-lg p-4 bg-card flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-sm">
                    {s.exam_title ?? "Simulado Personalizado"}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {new Date(s.started_at).toLocaleDateString("pt-BR")} ·{" "}
                    {s.status === "completed" ? "Finalizado" : "Em andamento"}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  {s.status === "completed" && (
                    <div className="text-right font-mono text-xs">
                      <div>Acertos: {s.raw_score ?? 0}</div>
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
                    {s.status === "completed" ? "Ver resultado" : "Retomar"}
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
