"use client";

import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import { cn } from "@/lib/utils";

/**
 * Escapa cifrões monetários brasileiros (ex.: "R$ 50,00" ou "$ 100")
 * para que o remark-math não interprete dois valores em reais no mesmo
 * parágrafo como expressão KaTeX.
 */
function sanitizeCurrencyBeforeMath(input: string): string {
  return input.replace(/R\$\s*/g, "R\\$ ");
}

interface MarkdownMathProps {
  content: string;
  className?: string;
}

export function MarkdownMath({ content, className }: MarkdownMathProps) {
  if (!content) return null;
  const processed = sanitizeCurrencyBeforeMath(content);

  return (
    <div
      className={cn(
        "prose prose-sm max-w-none text-foreground/95 leading-relaxed",
        "prose-p:my-2 prose-blockquote:border-l-2 prose-blockquote:border-primary/50 prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-muted-foreground",
        "prose-strong:text-foreground prose-code:text-primary",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex]}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
