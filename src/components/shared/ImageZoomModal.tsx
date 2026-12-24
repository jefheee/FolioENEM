"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, ExternalLink, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MIN_SCALE = 1;
const MAX_SCALE = 4.5;

interface ImageZoomModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string | null;
  alt: string;
  title?: string;
  subtitle?: string;
  downloadName?: string;
  whiteBackdrop?: boolean;
}

export function ImageZoomModal({
  open,
  onOpenChange,
  src,
  alt,
  title,
  subtitle,
  downloadName,
  whiteBackdrop = true,
}: ImageZoomModalProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);

  const resetView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        resetView();
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange, resetView],
  );

  // Zoom fluido via scroll do mouse (sem pulos travados)
  useEffect(() => {
    const el = viewportRef.current;
    if (!open || !el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setScale((prev) => {
        const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((prev * factor).toFixed(3))));
        if (next <= 1.01) {
          setOffset({ x: 0, y: 0 });
          return 1;
        }
        return next;
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open]);

  const zoomBy = (factor: number) => {
    setScale((prev) => {
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((prev * factor).toFixed(2))));
      if (next <= 1.01) {
        setOffset({ x: 0, y: 0 });
        return 1;
      }
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scale <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    setOffset({
      x: dragStartRef.current.origX + (e.clientX - dragStartRef.current.clientX),
      y: dragStartRef.current.origY + (e.clientY - dragStartRef.current.clientY),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 2) {
      pinchRef.current = null;
      return;
    }
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);

    if (!pinchRef.current) {
      pinchRef.current = { dist, scale };
      return;
    }

    const ratio = dist / pinchRef.current.dist;
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((pinchRef.current.scale * ratio).toFixed(2))));
    setScale(next);
    if (next <= 1.01) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  const handleDoubleClick = () => {
    if (scale > 1.05) {
      resetView();
    } else {
      setScale(2.2);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-5xl w-[95vw] max-h-[92dvh] flex flex-col p-0 overflow-hidden gap-0 bg-card border-border"
      >
        <div className="shrink-0 px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <DialogTitle className="text-sm font-semibold text-foreground truncate">
              {title ?? alt}
            </DialogTitle>
            <p className="text-[11px] text-muted-foreground truncate">
              {subtitle ?? "Use o scroll do mouse ou pinça para zoom fluido · Arraste para mover · Duplo clique reseta"}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => zoomBy(0.82)}
              disabled={scale <= 1}
              aria-label="Diminuir zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono text-xs tabular-nums min-w-[48px] text-center text-foreground">
              {Math.round(scale * 100)}%
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => zoomBy(1.22)}
              disabled={scale >= MAX_SCALE}
              aria-label="Aumentar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={resetView}
              disabled={scale === 1 && offset.x === 0 && offset.y === 0}
              aria-label="Resetar zoom"
              title="Resetar zoom (100%)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>

            {src && (
              <>
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center size-8 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                  title="Abrir em nova aba"
                  aria-label="Abrir em nova aba"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {downloadName && (
                  <a
                    href={src}
                    download={downloadName}
                    className="inline-flex items-center justify-center size-8 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    title="Baixar imagem"
                    aria-label="Baixar imagem"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                )}
              </>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => handleOpenChange(false)}
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={handleDoubleClick}
          className={cn(
            "relative flex-1 min-h-[340px] max-h-[78dvh] overflow-hidden flex items-center justify-center select-none touch-none p-4",
            whiteBackdrop ? "bg-white" : "bg-background",
            scale > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in",
          )}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={alt}
              draggable={false}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                transition: dragging ? "none" : "transform 80ms ease-out",
              }}
              className="max-h-[72dvh] max-w-full object-contain pointer-events-none select-none"
            />
          ) : (
            <span className="text-sm text-muted-foreground">Carregando imagem...</span>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
