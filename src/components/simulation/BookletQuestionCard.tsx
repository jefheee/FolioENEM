"use client";

import { useEffect, useMemo, useRef } from "react";
import { Flag, Scissors } from "lucide-react";
import type { BookletQuestion } from "@/lib/booklet/paginator";
import type { BookletThemeConfig } from "@/lib/booklet/themes";
import { formatQuestion } from "@/lib/questions/format-question";
import { MarkdownMath } from "@/components/shared/MarkdownMath";
import { QuestionImage } from "@/components/shared/QuestionImage";
import { cn } from "@/lib/utils";

/**
 * Aplica marcações <mark> de forma segura apenas em TextNodes dentro do container.
 */
function applyTextHighlights(container: HTMLElement, phrases: string[]) {
  if (phrases.length === 0) return;

  for (const phrase of phrases) {
    const clean = phrase.trim();
    if (clean.length < 3) continue;

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let node = walker.nextNode();
    while (node) {
      const parent = node.parentElement;
      if (
        parent &&
        parent.tagName !== "MARK" &&
        !parent.closest(".katex") &&
        node.nodeValue &&
        node.nodeValue.includes(clean)
      ) {
        textNodes.push(node as Text);
      }
      node = walker.nextNode();
    }

    for (const textNode of textNodes) {
      const text = textNode.nodeValue ?? "";
      const pos = text.indexOf(clean);
      if (pos === -1) continue;

      const before = document.createTextNode(text.slice(0, pos));
      const mark = document.createElement("mark");
      mark.className =
        "bg-amber-300/75 dark:bg-amber-400/35 text-foreground rounded-xs px-0.5";
      mark.textContent = clean;
      const after = document.createTextNode(text.slice(pos + clean.length));

      const frag = document.createDocumentFragment();
      if (before.nodeValue) frag.appendChild(before);
      frag.appendChild(mark);
      if (after.nodeValue) frag.appendChild(after);
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }
}

interface BookletQuestionCardProps {
  question: BookletQuestion;
  theme: BookletThemeConfig;
  isPaper: boolean;
  selectedOption?: string;
  crossedOptions: string[];
  isFlagged: boolean;
  highlighterOn: boolean;
  highlights: string[];
  onSelectOption: (questionId: string, letter: string) => void;
  onToggleCross: (questionId: string, letter: string) => void;
  onToggleFlag: (questionId: string) => void;
  onAddHighlight: (questionId: string, text: string) => void;
}

export function BookletQuestionCard({
  question,
  theme,
  isPaper,
  selectedOption,
  crossedOptions,
  isFlagged,
  highlighterOn,
  highlights,
  onSelectOption,
  onToggleCross,
  onToggleFlag,
  onAddHighlight,
}: BookletQuestionCardProps) {
  const proseRef = useRef<HTMLDivElement | null>(null);
  const highlightKey = highlights.join("||");
  const palette = isPaper ? theme.paper : theme.blackout;

  const formatted = useMemo(
    () =>
      formatQuestion({
        context_md: question.context_md,
        statement_md: question.statement_md,
      }),
    [question.context_md, question.statement_md],
  );

  useEffect(() => {
    if (!proseRef.current || highlights.length === 0) return;
    applyTextHighlights(proseRef.current, highlights);
  }, [question.id, highlightKey, highlights]);

  const handleProseSelection = () => {
    if (!highlighterOn) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (text.length < 3 || text.length > 260) return;
    if (proseRef.current && !proseRef.current.contains(sel.anchorNode)) return;

    onAddHighlight(question.id, text);
    sel.removeAllRanges();
  };

  return (
    <article className="booklet-official-font space-y-2 pb-3 border-b-[3px] border-double border-border/80 last:border-b-0 last:pb-0">
      {/* Question Header: QUESTÃO XX + rounded colored bar + Flag */}
      <div className="flex items-center gap-2 pb-0.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <h3
            className="font-extrabold tracking-wide uppercase"
            style={{ fontSize: "calc(11px * var(--booklet-font-scale, 1))" }}
          >
            QUESTÃO {String(question.number).padStart(2, "0")}
          </h3>
          {question.shared_passage_id && (
            <span className="font-mono text-[9px] px-1 py-0.5 rounded bg-muted text-muted-foreground">
              Texto-base
            </span>
          )}
        </div>

        <div
          aria-hidden="true"
          className={cn(
            "flex-1 h-2 rounded-full",
            palette.bannerBg,
          )}
        />

        <button
          type="button"
          onClick={() => onToggleFlag(question.id)}
          title={isFlagged ? "Remover marcação TRI" : "Marcar para revisar (TRI)"}
          className={cn(
            "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono transition-colors shrink-0",
            isFlagged
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Flag
            className={cn(
              "w-2.5 h-2.5",
              isFlagged &&
                "fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400",
            )}
          />
          <span className="hidden sm:inline">{isFlagged ? "TRI" : "Revisar"}</span>
        </button>
      </div>

      {/* Prose + References + Images + Command */}
      <div
        ref={proseRef}
        key={`${question.id}-${highlightKey}`}
        onMouseUp={handleProseSelection}
        onTouchEnd={handleProseSelection}
        style={{
          fontSize: "calc(11.5px * var(--booklet-font-scale, 1))",
          lineHeight: 1.42,
        }}
        className={cn(
          "exam-reading-prose space-y-1.5 min-w-0",
          highlighterOn && "selection:bg-amber-300 selection:text-black cursor-text",
        )}
      >
        {formatted.paragraphs.map((p, i) => (
          <MarkdownMath key={i} content={p} />
        ))}

        {formatted.references.length > 0 && (
          <div className="space-y-0.5 pt-0.5">
            {formatted.references.map((ref, i) => (
              <p
                key={i}
                className="text-right leading-snug opacity-70"
                style={{ fontSize: "calc(9.5px * var(--booklet-font-scale, 1))" }}
              >
                {ref}
              </p>
            ))}
          </div>
        )}

        {question.images_json?.map((src, i) => (
          <QuestionImage
            key={i}
            src={src}
            alt={`Imagem Questão ${question.number}`}
          />
        ))}

        {formatted.commandMd && (
          <div className="font-medium pt-0.5 text-foreground">
            <MarkdownMath content={formatted.commandMd} />
          </div>
        )}
      </div>

      {/* Alternatives with dark/black filled circles and bold white letters */}
      <div className="space-y-1 pt-0.5">
        {question.alternatives_json?.map((alt) => {
          const isSelected = selectedOption === alt.letter;
          const isCrossed = crossedOptions.includes(alt.letter);

          return (
            <div
              key={alt.letter}
              onContextMenu={(e) => {
                e.preventDefault();
                onToggleCross(question.id, alt.letter);
              }}
              className={cn(
                "group flex items-start gap-1.5 rounded px-1.5 py-1 transition-colors",
                isSelected
                  ? isPaper
                    ? "bg-amber-500/15 ring-1 ring-amber-700/40"
                    : "bg-primary/15 ring-1 ring-primary/50"
                  : "hover:bg-muted/60",
                isCrossed && "opacity-40",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectOption(question.id, alt.letter)}
                className="flex-1 flex items-start gap-2 text-left min-w-0"
              >
                <span
                  className={cn(
                    "text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-transform",
                    isSelected
                      ? "bg-primary text-primary-foreground ring-2 ring-primary/40 scale-105"
                      : isPaper
                        ? "bg-[#141413] text-white"
                        : "bg-[#E4E4E7] text-[#0A0A0B]",
                  )}
                >
                  {alt.letter}
                </span>
                <div
                  style={{
                    fontSize: "calc(11px * var(--booklet-font-scale, 1))",
                    lineHeight: 1.36,
                  }}
                  className={cn("flex-1 min-w-0", isCrossed && "line-through")}
                >
                  {alt.text && <MarkdownMath content={alt.text} />}
                  {alt.file && (
                    <QuestionImage src={alt.file} alt={`Alternativa ${alt.letter}`} />
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleCross(question.id, alt.letter)}
                title={isCrossed ? "Desfazer risco" : "Riscar alternativa"}
                aria-label={
                  isCrossed
                    ? `Desfazer risco da alternativa ${alt.letter}`
                    : `Riscar alternativa ${alt.letter}`
                }
                className={cn(
                  "shrink-0 rounded p-0.5 text-xs transition-opacity",
                  isCrossed
                    ? "text-primary opacity-100"
                    : "text-muted-foreground opacity-50 sm:opacity-0 sm:group-hover:opacity-100 hover:text-foreground",
                )}
              >
                <Scissors className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </article>
  );
}
