"use client";

import { useState } from "react";
import { ZoomIn } from "lucide-react";
import { ImageZoomModal } from "@/components/shared/ImageZoomModal";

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
      <div className="my-2.5 flex justify-center">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed(true);
          }}
          className="group relative inline-block rounded-md border border-border bg-white p-2 transition hover:border-primary/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-zoom-in"
          title="Clique para ampliar com zoom fluido"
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

      <ImageZoomModal
        open={zoomed}
        onOpenChange={setZoomed}
        src={imgSrc}
        alt={alt}
      />
    </>
  );
}
