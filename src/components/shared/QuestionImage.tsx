"use client";

import { useState } from "react";
import { ZoomIn, ZoomOut, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function toGithubFallback(url: string): string {
  if (url.startsWith("https://enem.dev/")) {
    return url.replace(
      "https://enem.dev/",
      "https://raw.githubusercontent.com/yunger7/enem-api/main/public/",
    );
  }
  return url;
}

interface QuestionImageProps {
  src: string;
  alt?: string;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function QuestionImage({ src, alt = "Imagem da questão" }: QuestionImageProps) {
  const [imgSrc, setImgSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [scale, setScale] = useState<number>(1);

  if (failed || !imgSrc) return null;

  return (
    <>
      <div className="my-3 flex justify-center">
        <button
          type="button"
          onClick={() => {
            setScale(1);
            setZoomed(true);
          }}
          className="group relative inline-block rounded-md border border-border bg-white p-2 transition hover:border-primary/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title="Clique para ampliar imagem"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imgSrc}
            alt={alt}
            loading="lazy"
            onError={() => {
              const fallback = toGithubFallback(imgSrc);
              if (fallback !== imgSrc) {
                setImgSrc(fallback);
              } else {
                setFailed(true);
              }
            }}
            className="max-h-72 w-auto object-contain mx-auto rounded-sm"
          />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-background/90 border border-border px-2 py-1 text-[11px] font-mono text-foreground opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition shadow-sm">
            <ZoomIn className="w-3 h-3" />
            Ampliar
          </span>
        </button>
      </div>

      <Dialog open={zoomed} onOpenChange={setZoomed}>
        <DialogContent className="max-w-5xl bg-card border-border p-4 space-y-3">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <div className="flex items-center justify-between gap-2 pr-8">
            <span className="font-mono text-xs text-muted-foreground truncate">
              {alt}
            </span>
            <div className="flex items-center gap-1">
              {ZOOM_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setScale(lvl)}
                  className={cn(
                    "px-2 py-1 rounded text-xs font-mono border transition",
                    scale === lvl
                      ? "border-primary bg-primary/15 text-foreground font-semibold"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {Math.round(lvl * 100)}%
                </button>
              ))}
              {scale > 1 && (
                <button
                  type="button"
                  onClick={() => setScale(1)}
                  className="p-1 rounded border border-border text-muted-foreground hover:text-foreground"
                  title="Reduzir zoom"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="p-1 rounded border border-border text-muted-foreground hover:text-foreground ml-1"
                aria-label="Fechar ampliação"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-auto max-h-[78vh] rounded-md border border-border bg-white p-4 flex items-start justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imgSrc}
              alt={alt}
              style={{
                width: scale === 1 ? "auto" : `${scale * 100}%`,
                maxWidth: scale === 1 ? "100%" : "none",
              }}
              className="max-h-[72vh] object-contain transition-all"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
