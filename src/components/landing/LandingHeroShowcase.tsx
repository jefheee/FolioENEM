"use client";

import {
  BookOpen,
  FileText,
  GraduationCap,
  PenTool,
} from "lucide-react";
import { LandingPreview } from "@/components/landing/LandingPreview";

const CALLOUTS = [
  {
    title: "Caderno Oficial Real",
    desc: "Folheamento em 2 colunas, modo Papel/Blackout, riscar distratores e flag TRI.",
    icon: FileText,
    badge: "Prova 2009–2026",
  },
  {
    title: "Questões & Flashcards SM-2",
    desc: "Banco oficial com fórmulas KaTeX e revisão espaçada automática dos seus erros.",
    icon: BookOpen,
    badge: "Active Recall",
  },
  {
    title: "Histórico + Notas de Corte",
    desc: "Importe PDF ou texto do INEP e veja em quais cursos do SiSU e UDESC sua nota passa.",
    icon: GraduationCap,
    badge: "Pesos Reais",
  },
  {
    title: "Redação Calibrada INEP",
    desc: "Folha oficial de 30 linhas com contagem de conectivos e rubrica C1–C5.",
    icon: PenTool,
    badge: "Cartilha 2025",
  },
];

export function LandingHeroShowcase() {
  return (
    <div className="space-y-6">
      {/* 4 callouts conectados ao redor do mockup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {CALLOUTS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="relative rounded-xl border border-border bg-card p-4 text-left flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-secondary text-muted-foreground border border-border">
                  {item.badge}
                </span>
              </div>
              <div>
                <h3 className="font-heading text-sm font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                  {item.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Mockup central interativo do Fólio */}
      <div className="relative">
        <div className="hidden lg:grid grid-cols-4 gap-3 px-12 -mb-px">
          <div className="h-4 border-l border-dashed border-primary/40 mx-auto" />
          <div className="h-4 border-l border-dashed border-primary/40 mx-auto" />
          <div className="h-4 border-l border-dashed border-primary/40 mx-auto" />
          <div className="h-4 border-l border-dashed border-primary/40 mx-auto" />
        </div>
        <LandingPreview />
      </div>
    </div>
  );
}
