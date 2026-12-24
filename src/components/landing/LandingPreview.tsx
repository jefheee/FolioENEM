"use client";

import { useState } from "react";
import { BookOpen, CheckCircle2, FileText, PenTool, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type PreviewMode = "simulado" | "estudo" | "redacao";

export function LandingPreview() {
  const [mode, setMode] = useState<PreviewMode>("simulado");

  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden">
      <div className="border-b border-border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-secondary/40">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("simulado")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition",
              mode === "simulado"
                ? "bg-background text-foreground border border-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            Caderno Oficial (2 Colunas)
          </button>
          <button
            type="button"
            onClick={() => setMode("estudo")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition",
              mode === "estudo"
                ? "bg-background text-foreground border border-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Estudo Livre + Professor IA
          </button>
          <button
            type="button"
            onClick={() => setMode("redacao")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition",
              mode === "redacao"
                ? "bg-background text-foreground border border-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <PenTool className="w-3.5 h-3.5" />
            Redação Calibrada
          </button>
        </div>

        <span className="font-mono text-[11px] text-muted-foreground">
          Modo Papel / Blackout
        </span>
      </div>

      {mode === "simulado" && (
        <div className="p-5 sm:p-6 bg-[#FBFBF9] text-[#141413]">
          <div className="flex items-center justify-between border-b border-[#DFDDD5] pb-3 mb-4">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#5C5B57]">
              Matemática e suas Tecnologias — Caderno Azul
            </span>
            <span className="font-mono text-xs tabular-nums font-medium">
              04:42:18 restantes
            </span>
          </div>
          <div className="grid md:grid-cols-2 gap-6 font-serif text-[15px] leading-relaxed">
            <div className="space-y-3 md:border-r md:border-[#DFDDD5] md:pr-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider bg-[#141413] text-[#FBFBF9] px-2 py-0.5 rounded-sm">
                  Questão 136
                </span>
                <span className="font-mono text-[11px] text-[#5C5B57]">
                  Porcentagem · Regra de três
                </span>
              </div>
              <p>
                Um reservatório hídrico operava com 60% de sua capacidade total no
                início da estação seca. Após dois meses sem chuvas, o volume
                armazenado sofreu redução de 25% em relação ao volume inicial.
              </p>
              <p className="font-medium">
                Qual percentual da capacidade total do reservatório permaneceu
                disponível?
              </p>
            </div>
            <div className="space-y-2 text-sm font-sans">
              {[
                { l: "A", t: "35%", crossed: true },
                { l: "B", t: "40%", crossed: false },
                { l: "C", t: "45%", crossed: false, selected: true },
                { l: "D", t: "50%", crossed: true },
                { l: "E", t: "75%", crossed: false },
              ].map((alt) => (
                <div
                  key={alt.l}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded border transition",
                    alt.selected
                      ? "border-[#8C5E1A] bg-[#8C5E1A]/10"
                      : "border-[#DFDDD5] bg-white",
                    alt.crossed && "opacity-45 line-through",
                  )}
                >
                  <span className="font-mono text-xs font-semibold w-5">
                    {alt.l}
                  </span>
                  <span>{alt.t}</span>
                </div>
              ))}
              <p className="text-[11px] text-[#5C5B57] pt-1 font-mono">
                Clique direito para riscar distratores · Flag TRI disponível
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === "estudo" && (
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-secondary border border-border">
                ENEM 2023 · Q142
              </span>
              <span className="text-xs text-muted-foreground">
                Física · Eletrodinâmica
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-mono text-primary">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Active Recall: Certeza
            </span>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div className="space-y-2 text-sm">
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Leitura Estratégica
              </p>
              <p className="text-foreground/90 leading-relaxed">
                A questão pede a potência dissipada em um chuveiro após reduzir o
                comprimento da resistência pela metade sob tensão constante. Use{" "}
                <span className="font-mono text-primary">P = U² / R</span>.
              </p>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground pt-2">
                Pílula de Teoria
              </p>
              <p className="text-xs text-muted-foreground">
                Em ligação paralela (tensão U constante), menor resistência gera
                maior potência e maior aquecimento.
              </p>
            </div>
            <div className="border border-border rounded-md p-4 bg-background/60 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="w-3.5 h-3.5" />
                Análise dos Distratores (Cache Global)
              </div>
              <ul className="text-xs text-muted-foreground space-y-1.5">
                <li>
                  <strong className="text-foreground">A)</strong> Confunde
                  proporcionalidade direta com inversa.
                </li>
                <li>
                  <strong className="text-foreground">C) Correta:</strong>{" "}
                  Metade da resistência dobra a potência dissipada.
                </li>
                <li>
                  <strong className="text-foreground">D)</strong> Aplica U·I
                  assumindo corrente constante.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {mode === "redacao" && (
        <div className="p-5 sm:p-6 grid md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Folha Oficial (30 linhas)
            </p>
            <div className="border border-border rounded-md p-3 bg-background/50 font-serif text-sm leading-7 text-foreground/90">
              Dessa forma, cabe ao Ministério da Educação, por meio de campanhas
              nas escolas públicas, promover oficinas de letramento digital, a
              fim de mitigar a vulnerabilidade informacional...
            </div>
          </div>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Laudo Calibrado (INEP 2025)
              </span>
              <span className="font-mono text-sm font-semibold text-primary">
                920 / 1000
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-xs">
              {[
                { c: "C1", s: 160 },
                { c: "C2", s: 200 },
                { c: "C3", s: 160 },
                { c: "C4", s: 200 },
                { c: "C5", s: 200 },
              ].map((item) => (
                <div
                  key={item.c}
                  className="border border-border rounded py-1.5 bg-background/60"
                >
                  <div className="text-[10px] text-muted-foreground">{item.c}</div>
                  <div className="font-semibold">{item.s}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              C5 completa: Agente (MEC), Ação (promover oficinas), Meio (campanhas
              nas escolas), Efeito (mitigar vulnerabilidade) e Detalhamento.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
