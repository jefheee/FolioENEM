"use client";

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
  fontSize: "sm" | "md" | "lg";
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
  onSelectOption: (questionId: string, letter: string) => void;
  onToggleCross: (questionId: string, letter: string) => void;
  onToggleFlag: (questionId: string) => void;
  onAddHighlight: (questionId: string, text: string) => void;
}

function MiniBarcode({ code }: { code: string }) {
  const bars = Array.from(code).flatMap((ch, idx) => {
    const v = ch.charCodeAt(0) + idx * 5;
    return [(v % 2) + 1, 1, ((v >> 1) % 3) + 1, 1];
  });

  return (
    <div className="inline-flex flex-col items-center select-none">
      <div className="flex items-stretch h-4 bg-white px-1 py-0.5 border border-black/15">
        {bars.map((w, i) => (
          <span
            key={i}
            style={{ width: `${w}px` }}
            className={i % 2 === 0 ? "bg-black" : "bg-white"}
          />
        ))}
      </div>
      <span className="font-mono text-[8px] tracking-[0.16em] opacity-75">
        *{code}*
      </span>
    </div>
  );
}

function getFooterAreaLabel(page: Exclude<BookletPage, { type: "cover" }>, day: 1 | 2): string {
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
  fontSize,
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
  onSelectOption,
  onToggleCross,
  onToggleFlag,
  onAddHighlight,
}: BookletPageViewProps) {
  const palette = isPaper ? theme.paper : theme.blackout;
  const isEven = page.pageNumber % 2 === 0;
  const code = `${theme.codePrefix}${page.pageNumber}`;
  const dayLabel = day === 1 ? "1º DIA" : "2º DIA";
  const footerArea = getFooterAreaLabel(page, day);

  return (
    <div
      className={cn(
        "relative flex flex-col justify-between rounded-sm border shadow-sm overflow-hidden",
        "min-h-[780px] p-5 sm:p-7",
        isPaper
          ? "bg-white text-[#141413] border-[#D4D2CA]"
          : "bg-[#111113] text-[#F4F4F5] border-[#27272C]",
      )}
    >
      {/* Top Alternating Header */}
      <div>
        <header
          className={cn(
            "flex items-center justify-between gap-3 pb-2 mb-4 border-b-2",
            palette.questionUnderline,
            isEven ? "flex-row" : "flex-row-reverse",
          )}
        >
          <MiniBarcode code={code} />

          <div
            className={cn(
              "flex items-baseline gap-2",
              isEven ? "text-right" : "text-left",
            )}
          >
            <div className="flex items-baseline">
              <span
                className={cn(
                  "font-sans text-lg sm:text-xl font-black tracking-tight",
                  palette.accentText,
                )}
              >
                enem
              </span>
              <span className="font-sans text-lg sm:text-xl font-light opacity-80">
                {year}
              </span>
            </div>
            <span className="hidden sm:inline text-[11px] opacity-65 border-l border-border pl-2">
              Exame Nacional do Ensino Médio
            </span>
          </div>
        </header>

        {/* Area Opening Banner */}
        {(page.type === "questions" || page.type === "shared_passage") &&
          page.isAreaStart && (
            <div
              className={cn(
                "mb-4 rounded-xs border px-3.5 py-2",
                palette.areaBannerBg,
                palette.areaBannerText,
                palette.bannerBorder,
              )}
            >
              <div className="font-sans text-xs sm:text-sm font-extrabold uppercase tracking-wide">
                {AREA_LABELS[page.area].fullName}
              </div>
              <div className="font-sans text-[11px] font-semibold opacity-90">
                {page.areaRangeLabel}
              </div>
            </div>
          )}

        {/* PAGE TYPE: QUESTIONS (2-column with central vertical divider) */}
        {page.type === "questions" && (
          <div
            className={cn(
              twoColumns && page.rightColumn.length > 0
                ? "grid md:grid-cols-2 gap-6 md:gap-0"
                : "max-w-2xl mx-auto space-y-6",
            )}
          >
            <div
              className={cn(
                "space-y-6 min-w-0",
                twoColumns &&
                  page.rightColumn.length > 0 &&
                  "md:pr-5 md:border-r md:border-border/80",
              )}
            >
              {page.leftColumn.map((q) => (
                <BookletQuestionCard
                  key={q.id}
                  question={q}
                  theme={theme}
                  isPaper={isPaper}
                  fontSize={fontSize}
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
              <div className="space-y-6 min-w-0 md:pl-5">
                {page.rightColumn.map((q) => (
                  <BookletQuestionCard
                    key={q.id}
                    question={q}
                    theme={theme}
                    isPaper={isPaper}
                    fontSize={fontSize}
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

        {/* PAGE TYPE: SHARED PASSAGE (Single-column with left line numbers 1..50) */}
        {page.type === "shared_passage" && (
          <div className="space-y-4">
            <div
              className={cn(
                "rounded-xs border px-3.5 py-2 font-sans text-xs font-bold",
                palette.softBg,
                palette.bannerBorder,
              )}
            >
              {page.title}
            </div>

            {page.subtitle && (
              <h2 className="font-serif text-base sm:text-lg font-bold text-center">
                {page.subtitle}
              </h2>
            )}

            <div className="exam-reading-prose space-y-2 text-[13.5px] leading-relaxed">
              {(() => {
                let lineNum = 0;
                return page.body.split("\n").map((line, idx) => {
                  const trimmed = line.trim();
                  if (!trimmed) {
                    return <div key={idx} className="h-2" />;
                  }
                  lineNum += 1;
                  return (
                    <div key={idx} className="flex items-baseline gap-3">
                      <span className="font-mono text-[10px] w-6 text-right shrink-0 text-muted-foreground select-none tabular-nums">
                        {lineNum}
                      </span>
                      <p className="flex-1 min-w-0 text-justify">{trimmed}</p>
                    </div>
                  );
                });
              })()}
            </div>

            {page.citation && (
              <p className="text-right text-[11px] text-muted-foreground pt-2">
                {page.citation}
              </p>
            )}
          </div>
        )}

        {/* PAGE TYPE: ESSAY PROPOSAL */}
        {page.type === "essay_proposal" && (
          <div className="space-y-4">
            <div className="text-center space-y-2 border-b border-border/70 pb-3">
              <h2 className="font-sans text-base sm:text-lg font-black uppercase tracking-wide">
                PROPOSTA DE REDAÇÃO
              </h2>
              <p className="text-xs sm:text-[13px] leading-relaxed text-justify">
                A partir da leitura dos textos motivadores e com base nos conhecimentos
                construídos ao longo de sua formação, redija um texto
                dissertativo-argumentativo em modalidade escrita formal da língua
                portuguesa sobre o tema{" "}
                <strong>
                  &ldquo;{page.theme ?? "Tema oficial do caderno"}&rdquo;
                </strong>
                , apresentando proposta de intervenção que respeite os direitos
                humanos. Selecione, organize e relacione, de forma coerente e coesa,
                argumentos e fatos para a defesa de seu ponto de vista.
              </p>
            </div>

            {page.supportingTexts.length > 0 ? (
              <div className="grid md:grid-cols-2 gap-5">
                {page.supportingTexts.map((st, idx) => (
                  <div
                    key={idx}
                    className="space-y-1.5 border border-border/60 rounded-xs p-3 bg-background/40"
                  >
                    <div className="font-sans text-xs font-extrabold uppercase tracking-wide">
                      {st.label}
                    </div>
                    {st.title && (
                      <div className="font-sans text-xs font-bold">{st.title}</div>
                    )}
                    {st.body && (
                      <div className="text-xs leading-relaxed">
                        <MarkdownMath content={st.body} />
                      </div>
                    )}
                    {st.image && (
                      <QuestionImage src={st.image} alt={st.label} />
                    )}
                    {st.citation && (
                      <p className="text-right text-[10px] text-muted-foreground">
                        {st.citation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded border border-dashed border-border p-6 text-center text-xs text-muted-foreground space-y-1">
                <p className="font-medium text-foreground">
                  Tema: {page.theme ?? "Proposta de Redação ENEM"}
                </p>
                <p>
                  Os textos motivadores detalhados ainda não foram importados para este
                  caderno. Utilize o tema acima para elaborar seu texto na folha ao lado.
                </p>
              </div>
            )}
          </div>
        )}

        {/* PAGE TYPE: ESSAY DRAFT / 30-LINE SHEET */}
        {page.type === "essay_draft" && (
          <div className="space-y-4">
            <div className="space-y-1.5 border-b border-border/70 pb-3">
              <h2 className="font-sans text-xs sm:text-sm font-black uppercase text-center tracking-wide">
                INSTRUÇÕES PARA A REDAÇÃO
              </h2>
              <ol className="list-decimal pl-5 text-[11px] leading-snug space-y-0.5 text-muted-foreground">
                <li>O rascunho da redação deve ser feito no espaço apropriado.</li>
                <li>
                  O texto definitivo deve ser escrito na folha própria, em até 30
                  (trinta) linhas.
                </li>
                <li>
                  A redação que apresentar cópia dos textos da Proposta de Redação ou
                  do Caderno de Questões terá o número de linhas copiadas
                  desconsiderado para a contagem de linhas.
                </li>
                <li>
                  Receberá nota zero, em qualquer das situações expressas a seguir, a
                  redação que:
                  <div className="pl-3">
                    <div>4.1. tiver até 7 (sete) linhas escritas, sendo considerada &ldquo;texto insuficiente&rdquo;;</div>
                    <div>4.2. fugir ao tema ou não atender ao tipo dissertativo-argumentativo;</div>
                    <div>4.3. apresentar parte do texto deliberadamente desconectada do tema proposto;</div>
                    <div>4.4. apresentar nome, assinatura, rubrica ou outras formas de identificação no espaço destinado ao texto.</div>
                  </div>
                </li>
              </ol>
            </div>

            {/* Tabs + Line Counter */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEssayTabChange("definitiva")}
                  className={cn(
                    "px-2.5 py-1 rounded text-xs font-medium border transition-colors",
                    essayTab === "definitiva"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Folha Definitiva (30 linhas)
                </button>
                <button
                  type="button"
                  onClick={() => onEssayTabChange("rascunho")}
                  className={cn(
                    "px-2.5 py-1 rounded text-xs font-medium border transition-colors",
                    essayTab === "rascunho"
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  Rascunho Livre
                </button>
              </div>

              <span
                className={cn(
                  "font-mono text-xs font-semibold",
                  essayLines > 30
                    ? "text-destructive"
                    : essayLines < 8
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-400",
                )}
              >
                {essayLines} / 30 linhas
              </span>
            </div>

            {/* 30-Line Ruled Grid with Diagonal Watermark */}
            <div className="relative border border-border rounded-xs overflow-hidden bg-background/60">
              {/* Diagonal Watermark */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span className="font-sans text-3xl sm:text-4xl font-black uppercase tracking-widest -rotate-25 opacity-[0.06] select-none whitespace-nowrap">
                  {essayTab === "rascunho"
                    ? "RASCUNHO DA REDAÇÃO"
                    : "FOLHA DE REDAÇÃO"}
                </span>
              </div>

              <div className="relative flex">
                {/* Line Numbers 1..30 */}
                <div
                  aria-hidden="true"
                  className="w-8 shrink-0 border-r border-border bg-muted/30 select-none"
                >
                  {Array.from({ length: 30 }, (_, idx) => (
                    <div
                      key={idx}
                      className="h-8 flex items-center justify-center font-mono text-[10px] text-muted-foreground border-b border-border/60 last:border-b-0"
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
                  className="essay-ruled-sheet flex-1 border-0 rounded-none bg-transparent font-serif text-[14.5px] px-3 py-0 min-h-[960px] resize-none focus-visible:ring-0"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Official Footer */}
      <footer
        className={cn(
          "mt-6 pt-2 border-t border-border/70 flex items-center justify-between gap-2 font-sans text-[10px] uppercase tracking-wider text-muted-foreground",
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
