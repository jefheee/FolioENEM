"use client";

import { useState } from "react";
import { ZoomIn, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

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

export function QuestionImage({ src, alt = "Imagem da questão" }: QuestionImageProps) {
  const [imgSrc, setImgSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  if (failed || !imgSrc) return null;

  return (
    <>
      <div className="my-3 flex justify-center">
        <button
          type="button"
          onClick={() => setZoomed(true)}
          className="group relative inline-block rounded-md border border-border bg-white/95 p-2 transition hover:border-primary/60 focus:outline-none"
          title="Ampliar imagem"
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
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-background/85 px-2 py-1 text-[11px] font-mono text-foreground opacity-0 group-hover:opacity-100 transition">
            <ZoomIn className="w-3 h-3" />
            Ampliar
          </span>
        </button>
      </div>

      <Dialog open={zoomed} onOpenChange={setZoomed}>
        <DialogContent className="max-w-4xl bg-card border-border p-4">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <div className="relative flex items-center justify-center bg-white rounded-md p-4">
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imgSrc}
              alt={alt}
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
