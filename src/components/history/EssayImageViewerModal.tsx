"use client";

import { useState } from "react";
import { Download, ExternalLink, ZoomIn, ZoomOut } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ZOOM_LEVELS = [100, 150, 200] as const;
type ZoomLevel = (typeof ZOOM_LEVELS)[number];

interface EssayImageViewerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageUrl: string | null;
  year: number;
  title?: string;
}

export function EssayImageViewerModal({
  open,
  onOpenChange,
  imageUrl,
  year,
  title,
}: EssayImageViewerModalProps) {
  const [zoom, setZoom] = useState<ZoomLevel>(100);

  const cycleZoom = (direction: "in" | "out") => {
    const idx = ZOOM_LEVELS.indexOf(zoom);
    if (direction === "in" && idx < ZOOM_LEVELS.length - 1) {
      setZoom(ZOOM_LEVELS[idx + 1]);
    } else if (direction === "out" && idx > 0) {
      setZoom(ZOOM_LEVELS[idx - 1]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden gap-0">
        <DialogHeader className="px-5 py-3.5 border-b border-border flex-row items-center justify-between gap-4 pr-12">
          <div>
            <DialogTitle className="font-serif text-lg font-medium">
              {title ?? `Folha de Redação — ENEM ${year}`}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Arquivo privado do participante · Use os controles para ampliar a leitura das linhas.
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Barra de controles de zoom e ações */}
        <div className="px-5 py-2.5 border-b border-border bg-secondary/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => cycleZoom("out")}
              disabled={zoom === 100}
              aria-label="Diminuir zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>

            {ZOOM_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setZoom(level)}
                className={cn(
                  "px-2.5 py-1 rounded-md font-mono text-xs tabular-nums border transition",
                  zoom === level
                    ? "border-primary bg-primary/15 text-foreground font-medium"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {level}%
              </button>
            ))}

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => cycleZoom("in")}
              disabled={zoom === 200}
              aria-label="Aumentar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
          </div>

          {imageUrl && (
            <div className="flex items-center gap-2">
              <a
                href={imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-foreground transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir em nova aba
              </a>
              <a
                href={imageUrl}
                download={`folha-redacao-enem-${year}.jpg`}
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-foreground transition"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar
              </a>
            </div>
          )}
        </div>

        {/* Área rolável com zoom */}
        <div className="flex-1 overflow-auto bg-background/80 p-4 min-h-[320px] max-h-[70vh]">
          {imageUrl ? (
            <div
              className="mx-auto transition-all duration-150"
              style={{
                width: `${zoom}%`,
                minWidth: zoom === 100 ? "100%" : `${zoom}%`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt={`Folha de redação do ENEM ${year}`}
                className="w-full h-auto rounded-md border border-border bg-card shadow-sm"
              />
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
              Carregando folha de redação...
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
