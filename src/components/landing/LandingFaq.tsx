"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQ_ITEMS = [
  {
    q: "O FólioENEM funciona mesmo sem chave de IA configurada?",
    a: "Sim. Todo o núcleo pedagógico — Caderno Paginado com folheamento, banco de questões oficiais, revisão espaçada SM-2, importação de PDF/boletim do INEP, folha oficial de redação de 30 linhas com rubrica C1–C5 e Simulador de Ingresso (SiSU, ProUni, FIES, UDESC) — roda 100% de forma determinística sem depender de IA.",
  },
  {
    q: "Como funciona a importação da minha nota do ENEM?",
    a: "No Diagnóstico ou na aba Histórico, você pode enviar o PDF da Versão Impressa / Vista Pedagógica ou simplesmente copiar e colar o texto da Página do Participante do INEP. O parser local extrai ano, inscrição, notas das 4 áreas e competências C1–C5 instantaneamente.",
  },
  {
    q: "Os pesos e notas de corte do meu curso-alvo são reais?",
    a: "Sim. Ao escolher seu curso e UF, o FólioENEM consulta o catálogo oficial de cursos e calcula automaticamente os pesos médios por área (LC, CH, CN, MT e Redação) e a nota de corte de referência para orientar suas recomendações diárias.",
  },
  {
    q: "O Caderno Paginado é fiel à prova impressa do ENEM?",
    a: "Sim. Você pode alternar entre o Modo Blackout e o Modo Papel Oficial, folhear página a página em duas colunas, usar marca-texto, riscar distratores e marcar questões para revisão TRI.",
  },
  {
    q: "Como os flashcards e a revisão espaçada (SM-2) funcionam?",
    a: "Toda questão errada ou marcada com baixa confiança entra automaticamente na fila de revisão espaçada SM-2, junto com flashcards do acervo vinculados ao tema, para você revisar no intervalo ideal antes de esquecer.",
  },
];

export function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.q}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-secondary/30 transition-colors"
            >
              <span className="text-sm sm:text-base font-medium text-foreground">
                {item.q}
              </span>
              <ChevronDown
                className={cn(
                  "w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200",
                  isOpen && "rotate-180 text-primary",
                )}
              />
            </button>
            {isOpen && (
              <div className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
