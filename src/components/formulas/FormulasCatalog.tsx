"use client";

import { useMemo, useState } from "react";
import katex from "katex";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FormulaItem {
  id: string;
  area: string;
  discipline: string;
  topic: string;
  title: string;
  latex: string;
  variables_json: Array<{ symbol: string; meaning: string; unit?: string }>;
  when_to_use: string;
  common_trap: string;
}

function KatexBlock({ latex, display = true }: { latex: string; display?: boolean }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
      });
    } catch {
      return latex;
    }
  }, [latex, display]);

  return (
    <div
      className="overflow-x-auto py-1"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function FormulasCatalog({ formulas }: { formulas: FormulaItem[] }) {
  const [discipline, setDiscipline] = useState<string>("Todas");
  const [query, setQuery] = useState("");

  const disciplines = ["Todas", "Matemática", "Física", "Química"];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return formulas.filter((f) => {
      if (discipline !== "Todas" && f.discipline !== discipline) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.topic.toLowerCase().includes(q) ||
        f.when_to_use.toLowerCase().includes(q)
      );
    });
  }, [formulas, discipline, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {disciplines.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDiscipline(d)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-medium border transition",
                discipline === d
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground",
              )}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar fórmula ou assunto..."
            className="pl-8 h-9 text-sm"
          />
        </div>
      </div>

      <p className="font-mono text-xs text-muted-foreground">
        {filtered.length} fórmulas exibidas
      </p>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((f) => (
          <div
            key={f.id}
            className="border border-border rounded-lg p-5 bg-card flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border/60">
                  {f.discipline} · {f.topic}
                </span>
              </div>
              <h3 className="font-serif text-lg font-medium text-foreground">{f.title}</h3>
              <div className="border border-border rounded-md bg-secondary/40 px-3 py-2 text-center text-foreground">
                <KatexBlock latex={f.latex} />
              </div>
              {f.when_to_use && (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Quando usar: </strong>
                  {f.when_to_use}
                </p>
              )}
              {f.common_trap && (
                <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1.5 leading-relaxed">
                  <strong className="font-medium">Pegadinha comum: </strong>
                  {f.common_trap}
                </p>
              )}
            </div>

            {Array.isArray(f.variables_json) && f.variables_json.length > 0 && (
              <div className="border-t border-border pt-3 space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Legenda das variáveis
                </div>
                <div className="space-y-1">
                  {f.variables_json.slice(0, 6).map((v, idx) => (
                    <div
                      key={idx}
                      className="flex items-baseline justify-between gap-2 text-xs"
                    >
                      <span className="font-mono text-primary shrink-0">
                        <KatexBlock latex={v.symbol} display={false} />
                      </span>
                      <span className="text-muted-foreground text-right">
                        {v.meaning}
                        {v.unit ? ` (${v.unit})` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
