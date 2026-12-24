"use client";

import { useEffect, useMemo, useRef } from "react";
import { Flag, Scissors } from "lucide-react";
import type { BookletQuestion } from "@/lib/booklet/paginator";
import type { BookletThemeConfig } from "@/lib/booklet/themes";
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

interface ParsedSegment {
  type: "divider" | "citation" | "prose";
  text: string;
}

function parseContextSegments(content: string): ParsedSegment[] {
  const blocks = content.split(/\n{2,}/);
  const segments: ParsedSegment[] = [];

  for (const raw of blocks) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (/^TEXTO\s+\d+$/i.test(trimmed)) {
      segments.push({ type: "divider", text: trimmed.toUpperCase() });
      continue;
    }

    const lines = trimmed.split("\n");
    const lastLine = lines[lines.length - 1]?.trim() ?? "";
    const isAbnt =
      /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,},/.test(lastLine) ||
      /Disponível em:\s*https?:\/\//i.test(lastLine);

    if (isAbnt && lines.length === 1) {
      segments.push({ type: "citation", text: trimmed });
    } else if (isAbnt && lines.length > 1) {
      const body = lines.slice(0, -1).join("\n").trim();
      if (body) segments.push({ type: "prose", text: body });
      segments.push({ type: "citation", text: lastLine });
    } else {
      segments.push({ type: "prose", text: trimmed });
    }
  }

  return segments;
}

interface BookletQuestionCardProps {
  question: BookletQuestion;
  theme: BookletThemeConfig;
  isPaper: boolean;
  fontSize: "sm" | "md" | "lg";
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
  fontSize,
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

  const segments = useMemo(
    () => (question.context_md ? parseContextSegments(question.context_md) : []),
    [question.context_md],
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
    <article
      className={cn(
        "space-y-3 pb-5 border-b border-border/50 last:border-b-0 last:pb-0",
        fontSize === "sm" && "text-[13px] leading-relaxed",
        fontSize === "md" && "text-[14px] leading-relaxed",
        fontSize === "lg" && "text-[15.5px] leading-relaxed",
      )}
    >
      {/* Question Header: QUESTÃO XX + thin colored underline + Flag */}
      <div
        className={cn(
          "flex items-center justify-between gap-2 pb-1 border-b-2",
          palette.questionUnderline,
        )}
      >
        <div className="flex items-center gap-2">
          <h3 className="font-sans text-xs sm:text-sm font-extrabold tracking-wide uppercase">
            QUESTÃO {String(question.number).padStart(2, "0")}
          </h3>
          {question.shared_passage_id && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
              Texto-base
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleFlag(question.id)}
          title={isFlagged ? "Remover marcação TRI" : "Marcar para revisar (TRI)"}
          className={cn(
            "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-mono transition-colors",
            isFlagged
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Flag
            className={cn(
              "w-3 h-3",
              isFlagged &&
                "fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400",
            )}
          />
          <span className="hidden sm:inline">{isFlagged ? "TRI" : "Revisar"}</span>
        </button>
      </div>

      {/* Prose + Images + Statement */}
      <div
        ref={proseRef}
        key={`${question.id}-${highlightKey}`}
        onMouseUp={handleProseSelection}
        onTouchEnd={handleProseSelection}
        className={cn(
          "exam-reading-prose space-y-2.5 min-w-0",
          highlighterOn && "selection:bg-amber-300 selection:text-black cursor-text",
        )}
      >
        {segments.map((seg, i) => {
          if (seg.type === "divider") {
            return (
              <div
                key={i}
                className="font-sans text-[11px] font-extrabold uppercase tracking-wider pt-1"
              >
                {seg.text}
              </div>
            );
          }
          if (seg.type === "citation") {
            return (
              <p
                key={i}
                className="text-right text-[11px] leading-snug text-muted-foreground"
              >
                {seg.text}
              </p>
            );
          }
          return <MarkdownMath key={i} content={seg.text} />;
        })}

        {question.images_json?.map((src, i) => (
          <QuestionImage
            key={i}
            src={src}
            alt={`Imagem Questão ${question.number}`}
          />
        ))}

        {question.statement_md && (
          <div className="font-medium pt-0.5 text-foreground">
            <MarkdownMath content={question.statement_md} />
          </div>
        )}
      </div>

      {/* Alternatives with dark/black filled circles and bold white letters */}
      <div className="space-y-1.5 pt-1">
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
                "group flex items-start gap-2 rounded px-2 py-1.5 transition-colors",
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
                className="flex-1 flex items-start gap-2.5 text-left min-w-0"
              >
                <span
                  className={cn(
                    "font-sans text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-transform",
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
                  className={cn(
                    "flex-1 min-w-0 text-[13px] leading-snug",
                    isCrossed && "line-through",
                  )}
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
                  "shrink-0 rounded p-1 text-xs transition-opacity",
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
