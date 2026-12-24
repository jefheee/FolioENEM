"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2, Target } from "lucide-react";
import { cn } from "@/lib/utils";

export interface HistoryRecordView {
  id: string;
  year: number;
  registration_number: string | null;
  language_choice: "ingles" | "espanhol" | null;
  lc_score: number | null;
  ch_score: number | null;
  cn_score: number | null;
  mt_score: number | null;
  essay_score: number | null;
  c1_score: number | null;
  c2_score: number | null;
  c3_score: number | null;
  c4_score: number | null;
  c5_score: number | null;
  essay_transcription: string | null;
  redacao_image_path: string | null;
  boletim_file_path: string | null;
  vista_pedagogica_file_path: string | null;
  notes: string | null;
}

export interface UserScoreGoals {
  targetCourse: string | null;
  lc: number | null;
  ch: number | null;
  cn: number | null;
  mt: number | null;
  essay: number | null;
}

const COMPETENCY_META = [
  { key: "c1_score", code: "C1", name: "Norma culta", tip: "Revisar sintaxe, pontuação e desvios gramaticais." },
  { key: "c2_score", code: "C2", name: "Tema e repertório", tip: "Aprofundar repertório sociocultural produtivo e estrutura dissertativa." },
  { key: "c3_score", code: "C3", name: "Projeto de texto", tip: "Organizar argumentos com autoria, seleção e desenvolvimento consistente." },
  { key: "c4_score", code: "C4", name: "Coesão textual", tip: "Usar conectivos interparágrafos e intraparágrafos sem repetições." },
  { key: "c5_score", code: "C5", name: "Intervenção", tip: "Garantir os 5 elementos: Agente, Ação, Meio/Modo, Efeito e Detalhamento." },
] as const;

function formatScore(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return Number(val).toFixed(1).replace(".0", "").replace(".", ",");
}

export function HistoryCharts({
  history,
  selectedId,
  goals,
}: {
  history: HistoryRecordView[];
  selectedId: string | null;
  goals: UserScoreGoals;
}) {
  const sortedAsc = useMemo(
    () => [...history].sort((a, b) => a.year - b.year),
    [history],
  );

  const selectedRecord = useMemo(
    () =>
      history.find((item) => item.id === selectedId) ??
      sortedAsc[sortedAsc.length - 1] ??
      null,
    [history, selectedId, sortedAsc],
  );

  const hasMultipleYears = sortedAsc.length >= 2;
  const [chartView, setChartView] = useState<"evolucao" | "meta">(
    hasMultipleYears ? "evolucao" : "meta",
  );

  const evolutionData = useMemo(
    () =>
      sortedAsc.map((row) => ({
        year: String(row.year),
        LC: row.lc_score !== null ? Number(row.lc_score) : null,
        CH: row.ch_score !== null ? Number(row.ch_score) : null,
        CN: row.cn_score !== null ? Number(row.cn_score) : null,
        MT: row.mt_score !== null ? Number(row.mt_score) : null,
        Redação: row.essay_score !== null ? Number(row.essay_score) : null,
      })),
    [sortedAsc],
  );

  const goalComparisonData = useMemo(() => {
    if (!selectedRecord) return [];
    return [
      {
        area: "LC",
        nota: selectedRecord.lc_score !== null ? Number(selectedRecord.lc_score) : 0,
        meta: goals.lc ?? 0,
        hasNota: selectedRecord.lc_score !== null,
        hasMeta: goals.lc !== null,
      },
      {
        area: "CH",
        nota: selectedRecord.ch_score !== null ? Number(selectedRecord.ch_score) : 0,
        meta: goals.ch ?? 0,
        hasNota: selectedRecord.ch_score !== null,
        hasMeta: goals.ch !== null,
      },
      {
        area: "CN",
        nota: selectedRecord.cn_score !== null ? Number(selectedRecord.cn_score) : 0,
        meta: goals.cn ?? 0,
        hasNota: selectedRecord.cn_score !== null,
        hasMeta: goals.cn !== null,
      },
      {
        area: "MT",
        nota: selectedRecord.mt_score !== null ? Number(selectedRecord.mt_score) : 0,
        meta: goals.mt ?? 0,
        hasNota: selectedRecord.mt_score !== null,
        hasMeta: goals.mt !== null,
      },
      {
        area: "Redação",
        nota: selectedRecord.essay_score !== null ? Number(selectedRecord.essay_score) : 0,
        meta: goals.essay ?? 0,
        hasNota: selectedRecord.essay_score !== null,
        hasMeta: goals.essay !== null,
      },
    ];
  }, [selectedRecord, goals]);

  const hasAnyGoal =
    goals.lc !== null ||
    goals.ch !== null ||
    goals.cn !== null ||
    goals.mt !== null ||
    goals.essay !== null;

  const competencyData = useMemo(() => {
    if (!selectedRecord) return [];
    return COMPETENCY_META.map((item) => {
      const raw = selectedRecord[item.key];
      return {
        code: item.code,
        name: item.name,
        tip: item.tip,
        score: raw !== null && raw !== undefined ? Number(raw) : null,
      };
    });
  }, [selectedRecord]);

  const hasAnyCompetency = competencyData.some((c) => c.score !== null);
  const weakCompetencies = competencyData.filter(
    (c) => c.score !== null && c.score < 160,
  );

  const effectiveView = !hasMultipleYears ? "meta" : chartView;

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      {/* Gráfico 1: Evolução entre edições / Comparativo com Meta */}
      <div className="lg:col-span-7 border border-border rounded-xl bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-medium">
              {effectiveView === "evolucao"
                ? "Evolução Histórica por Área"
                : `ENEM ${selectedRecord?.year ?? ""} vs. Meta`}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {effectiveView === "evolucao"
                ? "Comparativo de notas oficiais entre as edições cadastradas."
                : hasAnyGoal
                  ? `Comparação da edição selecionada com suas metas${goals.targetCourse ? ` (${goals.targetCourse})` : ""}.`
                  : "Defina suas metas por área no Perfil ou Onboarding para acompanhar o gap."}
            </p>
          </div>

          {hasMultipleYears && (
            <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChartView("evolucao")}
                className={cn(
                  "px-2.5 py-1 rounded-md transition font-medium",
                  effectiveView === "evolucao"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Evolução ({sortedAsc.length})
              </button>
              <button
                type="button"
                onClick={() => setChartView("meta")}
                className={cn(
                  "px-2.5 py-1 rounded-md transition font-medium",
                  effectiveView === "meta"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                vs. Meta
              </button>
            </div>
          )}
        </div>

        <div className="h-72 w-full">
          {effectiveView === "evolucao" ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={evolutionData}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="year"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[300, 1000]}
                  ticks={[400, 550, 700, 850, 1000]}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "var(--foreground)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {goals.essay !== null && (
                  <ReferenceLine
                    y={goals.essay}
                    stroke="var(--primary)"
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="Redação"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="MT"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="CN"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="CH"
                  stroke="#A855F7"
                  strokeWidth={2}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="LC"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={goalComparisonData}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="area"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1000]}
                  ticks={[0, 250, 500, 750, 1000]}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--secondary)", opacity: 0.4 }}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "var(--foreground)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar
                  dataKey="nota"
                  name={`ENEM ${selectedRecord?.year ?? ""}`}
                  fill="var(--primary)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
                {hasAnyGoal && (
                  <Bar
                    dataKey="meta"
                    name="Sua Meta"
                    fill="var(--muted-foreground)"
                    fillOpacity={0.35}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Faixa de gaps em relação à meta */}
        {selectedRecord && hasAnyGoal && (
          <div className="grid grid-cols-5 gap-2 pt-2 border-t border-border">
            {goalComparisonData.map((row) => {
              const diff =
                row.hasNota && row.hasMeta ? Math.round(row.nota - row.meta) : null;
              return (
                <div
                  key={row.area}
                  className="rounded-md bg-secondary/40 px-2.5 py-2 text-center"
                >
                  <div className="font-mono text-[10px] uppercase text-muted-foreground">
                    {row.area}
                  </div>
                  <div className="font-mono text-xs font-semibold tabular-nums mt-0.5">
                    {row.hasNota ? formatScore(row.nota) : "—"}
                  </div>
                  {diff !== null && (
                    <div
                      className={cn(
                        "font-mono text-[10px] tabular-nums mt-0.5",
                        diff >= 0 ? "text-primary" : "text-destructive",
                      )}
                    >
                      {diff >= 0 ? `+${diff}` : diff}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Gráfico 2: Vista Pedagógica C1-C5 */}
      <div className="lg:col-span-5 border border-border rounded-xl bg-card p-5 flex flex-col justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-medium">
              Competências C1–C5 · {selectedRecord?.year ?? ""}
            </h2>
            {selectedRecord?.essay_score !== null &&
              selectedRecord?.essay_score !== undefined && (
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-secondary border border-border tabular-nums text-primary">
                  {selectedRecord.essay_score} / 1000
                </span>
              )}
          </div>
          <p className="text-xs text-muted-foreground">
            Competências abaixo de 160 aparecem destacadas como gargalo prioritário.
          </p>
        </div>

        {hasAnyCompetency ? (
          <>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={competencyData.map((c) => ({
                    code: c.code,
                    name: c.name,
                    score: c.score ?? 0,
                    isMissing: c.score === null,
                  }))}
                  margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="code"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 200]}
                    ticks={[0, 40, 80, 120, 160, 200]}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--secondary)", opacity: 0.4 }}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "var(--foreground)",
                    }}
                    formatter={(value, _name, item) => [
                      `${value} pts`,
                      (item?.payload as { name?: string })?.name ?? "Nota",
                    ]}
                  />
                  <ReferenceLine
                    y={160}
                    stroke="var(--muted-foreground)"
                    strokeDasharray="3 3"
                    strokeOpacity={0.7}
                  />
                  <Bar dataKey="score" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {competencyData.map((entry) => (
                      <Cell
                        key={entry.code}
                        fill={
                          entry.score === null
                            ? "var(--muted)"
                            : entry.score < 160
                              ? "var(--destructive)"
                              : "var(--primary)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {weakCompetencies.length > 0 ? (
              <div className="rounded-lg border border-destructive/35 bg-destructive/10 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {weakCompetencies.length === 1
                      ? "1 competência abaixo de 160 está travando sua nota:"
                      : `${weakCompetencies.length} competências abaixo de 160 estão travando sua nota:`}
                  </span>
                </div>
                <ul className="space-y-1 text-xs text-foreground/90">
                  {weakCompetencies.map((c) => (
                    <li key={c.code}>
                      <strong className="font-mono">{c.code}</strong> ({c.name} ·{" "}
                      <span className="font-mono tabular-nums">{c.score}</span>):{" "}
                      <span className="text-muted-foreground">{c.tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-lg border border-primary/35 bg-primary/10 p-3 flex items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span>
                  Todas as competências preenchidas estão em <strong>160+</strong>.
                  Mantenha o padrão rumo aos 960–1000.
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-border rounded-lg bg-secondary/20 space-y-2">
            <Target className="w-5 h-5 text-muted-foreground" />
            <p className="text-sm font-medium">
              Vista Pedagógica (C1–C5) ainda não informada para{" "}
              {selectedRecord?.year}
            </p>
            <p className="text-xs text-muted-foreground max-w-xs">
              Cole o texto da Vista Pedagógica na aba Colagem Rápida ou informe as
              notas C1–C5 ao editar esta edição.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
