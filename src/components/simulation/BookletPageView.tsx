"use client";

import { X } from "lucide-react";
import type { BookletPage } from "@/lib/booklet/paginator";
import type { BookletThemeConfig } from "@/lib/booklet/themes";
import { AREA_LABELS, type EnemArea } from "@/lib/pedagogy/taxonomy";
import { MarkdownMath } from "@/components/shared/MarkdownMath";
import { QuestionImage } from "@/components/shared/QuestionImage";
import { BookletQuestionCard } from "@/components/simulation/BookletQuestionCard";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface BookletPageViewProps {
  page: Exclude<BookletPage, { type: "cover" }>;
  year: number;
  day: 1 | 2;
  theme: BookletThemeConfig;
  isPaper: boolean;
  twoColumns: boolean;
  answers: Record<string, string>;
  crossed: Record<string, string[]>;
  flagged: string[];
  highlighterOn: boolean;
  highlights: Record<string, string[]>;
  essayTab: "definitiva" | "rascunho";
  essayDraft: string;
  essayFinal: string;
  essayLines: number;
  onEssayTabChange: (tab: "definitiva" | "rascunho") => void;
  onEssayDraftChange: (val: string) => void;
  onEssayFinalChange: (val: string) => void;
  onCloseEssay?: () => void;
  onSelectOption: (questionId: string, letter: string) => void;
  onToggleCross: (questionId: string, letter: string) => void;
  onToggleFlag: (questionId: string) => void;
  onAddHighlight: (questionId: string, text: string) => void;
  annotationLayer?: React.ReactNode;
}

function MiniBarcode({ code }: { code: string }) {
  const bars = Array.from(code).flatMap((ch, idx) => {
    const v = ch.charCodeAt(0) + idx * 5;
    return [(v % 2) + 1, 1, ((v >> 1) % 3) + 1, 1];
  });

  return (
    <div className="inline-flex flex-col items-center select-none">
      <div className="flex items-stretch h-3.5 bg-white px-1 py-0.5 border border-black/15">
        {bars.map((w, i) => (
          <span
            key={i}
            style={{ width: `${w}px` }}
            className={i % 2 === 0 ? "bg-black" : "bg-white"}
          />
        ))}
      </div>
      <span className="font-mono text-[7px] tracking-[0.14em] opacity-75">
        *{code}*
      </span>
    </div>
  );
}

function getFooterAreaLabel(
  page: Exclude<BookletPage, { type: "cover" }>,
  day: 1 | 2,
): string {
  if (page.type === "essay_proposal" || page.type === "essay_draft") {
    return "LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS E REDAÇÃO";
  }
  const area: EnemArea = page.area;
  if (day === 1 && area === "LC") {
    return "LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS E REDAÇÃO";
  }
  return AREA_LABELS[area].fullName.toUpperCase();
}

export function BookletPageView({
  page,
  year,
  day,
  theme,
  isPaper,
  twoColumns,
  answers,
  crossed,
  flagged,
  highlighterOn,
  highlights,
  essayTab,
  essayDraft,
  essayFinal,
  essayLines,
  onEssayTabChange,
  onEssayDraftChange,
  onEssayFinalChange,
  onCloseEssay,
  onSelectOption,
  onToggleCross,
  onToggleFlag,
  onAddHighlight,
  annotationLayer,
}: BookletPageViewProps) {
  const palette = isPaper ? theme.paper : theme.blackout;
  const isEven = page.pageNumber % 2 === 0;
  const code = `${theme.codePrefix}${page.pageNumber}`;
  const dayLabel = day === 1 ? "1º DIA" : "2º DIA";
  const footerArea = getFooterAreaLabel(page, day);

  return (
    <div
      className={cn(
        "booklet-official-font relative h-full w-full flex flex-col justify-between rounded-sm border shadow-sm overflow-hidden p-3.5 sm:p-5",
        isPaper
          ? "bg-white text-[#141413] border-[#D4D2CA]"
          : "bg-[#111113] text-[#F4F4F5] border-[#27272C]",
      )}
    >
      {annotationLayer}

      {/* Top Alternating Header */}
      <header
        className={cn(
          "flex items-center justify-between gap-2 pb-1.5 mb-2.5 border-b-2 shrink-0",
          palette.questionUnderline,
          isEven ? "flex-row" : "flex-row-reverse",
        )}
      >
        <MiniBarcode code={code} />

        <div
          className={cn(
            "flex items-baseline gap-1.5",
            isEven ? "text-right" : "text-left",
          )}
        >
          <div className="flex items-baseline">
            <span
              className={cn(
                "text-base sm:text-lg font-black tracking-tight",
                palette.accentText,
              )}
            >
              enem
            </span>
            <span className="text-base sm:text-lg font-light opacity-80">
              {year}
            </span>
          </div>
          <span className="hidden sm:inline text-[10px] opacity-65 border-l border-border pl-1.5">
            Exame Nacional do Ensino Médio
          </span>
        </div>
      </header>

      {/* Scroll-safe Inner Content (only scrolls if fontScale is bumped high) */}
      <div className="flex-1 min-h-0 overflow-y-auto folio-scroll pr-1">
        {/* Area Opening Banner */}
        {(page.type === "questions" || page.type === "shared_passage") &&
          page.isAreaStart && (
            <div
              className={cn(
                "mb-3 rounded-xs border px-3 py-1.5",
                palette.areaBannerBg,
                palette.areaBannerText,
                palette.bannerBorder,
              )}
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wide">
                {AREA_LABELS[page.area].fullName}
              </div>
              <div className="text-[10px] font-semibold opacity-90">
                {page.areaRangeLabel}
              </div>
            </div>
          )}

        {/* PAGE TYPE: QUESTIONS (2-column with central vertical divider) */}
        {page.type === "questions" && (
          <div
            className={cn(
              twoColumns && page.rightColumn.length > 0
                ? "grid sm:grid-cols-2 gap-4 sm:gap-0"
                : "max-w-xl mx-auto space-y-4",
            )}
          >
            <div
              className={cn(
                "space-y-4 min-w-0",
                twoColumns &&
                  page.rightColumn.length > 0 &&
                  "sm:pr-3.5 sm:border-r sm:border-border/80",
              )}
            >
              {page.leftColumn.map((q) => (
                <BookletQuestionCard
                  key={q.id}
                  question={q}
                  theme={theme}
                  isPaper={isPaper}
                  selectedOption={answers[q.id]}
                  crossedOptions={crossed[q.id] ?? []}
                  isFlagged={flagged.includes(q.id)}
                  highlighterOn={highlighterOn}
                  highlights={highlights[q.id] ?? []}
                  onSelectOption={onSelectOption}
                  onToggleCross={onToggleCross}
                  onToggleFlag={onToggleFlag}
                  onAddHighlight={onAddHighlight}
                />
              ))}
            </div>

            {twoColumns && page.rightColumn.length > 0 && (
              <div className="space-y-4 min-w-0 sm:pl-3.5">
                {page.rightColumn.map((q) => (
                  <BookletQuestionCard
                    key={q.id}
                    question={q}
                    theme={theme}
                    isPaper={isPaper}
                    selectedOption={answers[q.id]}
                    crossedOptions={crossed[q.id] ?? []}
                    isFlagged={flagged.includes(q.id)}
                    highlighterOn={highlighterOn}
                    highlights={highlights[q.id] ?? []}
                    onSelectOption={onSelectOption}
                    onToggleCross={onToggleCross}
                    onToggleFlag={onToggleFlag}
                    onAddHighlight={onAddHighlight}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* PAGE TYPE: SHARED PASSAGE (Single-column with left line numbers) */}
        {page.type === "shared_passage" && (
          <div className="space-y-3">
            <div
              className={cn(
                "rounded-xs border px-3 py-1.5 text-[11px] font-bold",
                palette.softBg,
                palette.bannerBorder,
              )}
            >
              {page.title}
            </div>

            {page.subtitle && (
              <h2
                className="font-bold text-center"
                style={{ fontSize: "calc(13.5px * var(--booklet-font-scale, 1))" }}
              >
                {page.subtitle}
              </h2>
            )}

            <div
              className="exam-reading-prose space-y-1.5"
              style={{
                fontSize: "calc(11.5px * var(--booklet-font-scale, 1))",
                lineHeight: 1.45,
              }}
            >
              {(() => {
                let lineNum = 0;
                return page.body.split("\n").map((line, idx) => {
                  const trimmed = line.trim();
                  if (!trimmed) {
                    return <div key={idx} className="h-1.5" />;
                  }
                  lineNum += 1;
                  return (
                    <div key={idx} className="flex items-baseline gap-2.5">
                      <span className="font-mono text-[9px] w-5 text-right shrink-0 text-muted-foreground select-none tabular-nums">
                        {lineNum}
                      </span>
                      <p className="flex-1 min-w-0 text-justify">{trimmed}</p>
                    </div>
                  );
                });
              })()}
            </div>

            {page.citation && (
              <p
                className="text-right opacity-70 pt-1"
                style={{ fontSize: "calc(9.5px * var(--booklet-font-scale, 1))" }}
              >
                {page.citation}
              </p>
            )}
          </div>
        )}

        {/* PAGE TYPE: ESSAY PROPOSAL */}
        {page.type === "essay_proposal" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-2">
              <h2 className="text-sm font-black uppercase tracking-wide">
                PROPOSTA DE REDAÇÃO
              </h2>
              {onCloseEssay && (
                <button
                  type="button"
                  onClick={onCloseEssay}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted transition-colors"
                >
                  <X className="w-3 h-3" />
                  Fechar / Cancelar Redação
                </button>
              )}
            </div>

            <p
              className="text-justify"
              style={{
                fontSize: "calc(11px * var(--booklet-font-scale, 1))",
                lineHeight: 1.42,
              }}
            >
              A partir da leitura dos textos motivadores e com base nos conhecimentos
              construídos ao longo de sua formação, redija um texto
              dissertativo-argumentativo em modalidade escrita formal da língua
              portuguesa sobre o tema{" "}
              <strong>
                &ldquo;{page.theme ?? "Tema oficial do caderno"}&rdquo;
              </strong>
              , apresentando proposta de intervenção que respeite os direitos
              humanos.
            </p>

            {page.supportingTexts.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {page.supportingTexts.map((st, idx) => (
                  <div
                    key={idx}
                    className="space-y-1 border border-border/60 rounded-xs p-2.5 bg-background/40"
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-wide">
                      {st.label}
                    </div>
                    {st.title && (
                      <div className="text-[10.5px] font-bold">{st.title}</div>
                    )}
                    {st.body && (
                      <div
                        style={{
                          fontSize: "calc(10.5px * var(--booklet-font-scale, 1))",
                          lineHeight: 1.38,
                        }}
                      >
                        <MarkdownMath content={st.body} />
                      </div>
                    )}
                    {st.image && <QuestionImage src={st.image} alt={st.label} />}
                    {st.citation && (
                      <p
                        className="text-right opacity-70"
                        style={{
                          fontSize: "calc(9px * var(--booklet-font-scale, 1))",
                        }}
                      >
                        {st.citation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded border border-dashed border-border p-4 text-center text-xs text-muted-foreground space-y-1">
                <p className="font-medium text-foreground">
                  Tema: {page.theme ?? "Proposta de Redação ENEM"}
                </p>
                <p>
                  Utilize o tema acima para elaborar seu texto dissertativo-argumentativo na
                  folha oficial ao lado.
                </p>
              </div>
            )}
          </div>
        )}

        {/* PAGE TYPE: ESSAY DRAFT / 30-LINE SHEET */}
        {page.type === "essay_draft" && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-1.5">
              <h2 className="text-xs font-black uppercase tracking-wide">
                FOLHA DE REDAÇÃO (30 LINHAS)
              </h2>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "font-mono text-[11px] font-semibold",
                    essayLines > 30
                      ? "text-destructive"
                      : essayLines < 8
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-400",
                  )}
                >
                  {essayLines}/30 linhas
                </span>
                {onCloseEssay && (
                  <button
                    type="button"
                    onClick={onCloseEssay}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-0.5 text-[10.5px] font-medium hover:bg-muted transition-colors"
                  >
                    <X className="w-3 h-3" />
                    Fechar
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEssayTabChange("definitiva")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium border transition-colors",
                    essayTab === "definitiva"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Folha Definitiva
                </button>
                <button
                  type="button"
                  onClick={() => onEssayTabChange("rascunho")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium border transition-colors",
                    essayTab === "rascunho"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Rascunho Livre
                </button>
              </div>
              <span className="text-[10px] text-muted-foreground">
                Mín. 8 · Máx. 30 linhas
              </span>
            </div>

            {/* 30-Line Ruled Grid with Diagonal Watermark */}
            <div className="relative border border-border rounded-xs overflow-hidden bg-background/60">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span className="text-2xl sm:text-3xl font-black uppercase tracking-widest -rotate-25 opacity-[0.06] select-none whitespace-nowrap">
                  {essayTab === "rascunho"
                    ? "RASCUNHO DA REDAÇÃO"
                    : "FOLHA DE REDAÇÃO"}
                </span>
              </div>

              <div className="relative flex">
                {/* Line Numbers 1..30 */}
                <div
                  aria-hidden="true"
                  className="w-7 shrink-0 border-r border-border bg-muted/30 select-none"
                >
                  {Array.from({ length: 30 }, (_, idx) => (
                    <div
                      key={idx}
                      className="h-[22px] flex items-center justify-center font-mono text-[9px] text-muted-foreground border-b border-border/60 last:border-b-0"
                    >
                      {idx + 1}
                    </div>
                  ))}
                </div>

                <Textarea
                  rows={30}
                  value={essayTab === "definitiva" ? essayFinal : essayDraft}
                  onChange={(e) =>
                    essayTab === "definitiva"
                      ? onEssayFinalChange(e.target.value)
                      : onEssayDraftChange(e.target.value)
                  }
                  placeholder={
                    essayTab === "definitiva"
                      ? "Transcreva aqui sua versão definitiva (8 a 30 linhas)..."
                      : "Rascunho e projeto de texto..."
                  }
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(to bottom, transparent, transparent 21px, var(--border) 21px, var(--border) 22px)",
                    lineHeight: "22px",
                  }}
                  className="flex-1 border-0 rounded-none bg-transparent font-serif text-[13px] px-2.5 py-0 min-h-[660px] resize-none focus-visible:ring-0"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Official Footer */}
      <footer
        className={cn(
          "mt-2 pt-1.5 border-t border-border/70 flex items-center justify-between gap-2 text-[9px] uppercase tracking-wider text-muted-foreground shrink-0",
          isEven ? "flex-row" : "flex-row-reverse",
        )}
      >
        <span className="font-mono font-bold text-foreground">
          {page.pageNumber}
        </span>
        <span className="truncate">
          {footerArea} · {dayLabel} · CADERNO {theme.cadernoNumber} · {theme.label}
        </span>
      </footer>
    </div>
  );
}
