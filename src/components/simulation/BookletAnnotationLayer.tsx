"use client";

import { useCallback, useRef, useState } from "react";
import type { BookletStroke, BookletStrokePoint } from "@/lib/workspace/types";
import { cn } from "@/lib/utils";

export type AnnotationTool = "pointer" | "pen" | "highlighter" | "eraser";

interface BookletAnnotationLayerProps {
  pageNumber: number;
  tool: AnnotationTool;
  penColor: string;
  highlighterColor: string;
  isPaper: boolean;
  strokes: BookletStroke[];
  onAddStroke: (pageNumber: number, stroke: BookletStroke) => void;
  onRemoveStroke: (pageNumber: number, strokeId: string) => void;
}

const VB_W = 1000;
const VB_H = 1414;
const MIN_POINT_DIST = 0.0035;

function buildSmoothSvgPath(points: BookletStrokePoint[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0];
    const x = (p.x * VB_W).toFixed(1);
    const y = (p.y * VB_H).toFixed(1);
    return `M ${x} ${y} L ${(p.x * VB_W + 0.5).toFixed(1)} ${(p.y * VB_H + 0.5).toFixed(1)}`;
  }

  const pts = points.map((p) => ({ x: p.x * VB_W, y: p.y * VB_H }));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;

  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }

  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function BookletAnnotationLayer({
  pageNumber,
  tool,
  penColor,
  highlighterColor,
  isPaper,
  strokes,
  onAddStroke,
  onRemoveStroke,
}: BookletAnnotationLayerProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeStroke, setActiveStroke] = useState<BookletStroke | null>(null);
  const activePointerId = useRef<number | null>(null);
  const isErasingRef = useRef(false);

  const getNormalizedPoint = useCallback(
    (clientX: number, clientY: number): BookletStrokePoint | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      return {
        x: Math.round(x * 10000) / 10000,
        y: Math.round(y * 10000) / 10000,
      };
    },
    [],
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === "pointer") return;
    if (e.button !== 0 && e.pointerType === "mouse") return;

    e.stopPropagation();

    if (tool === "eraser") {
      isErasingRef.current = true;
      activePointerId.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const isHighlighter = tool === "highlighter";
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    setActiveStroke({
      id,
      tool: isHighlighter ? "highlighter" : "pen",
      color: isHighlighter ? highlighterColor : penColor,
      width: isHighlighter ? 18 : 2.2,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === "pointer") return;
    if (activePointerId.current !== e.pointerId) return;

    if (tool === "eraser" && isErasingRef.current) {
      return;
    }

    if (!activeStroke) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    setActiveStroke((prev) => {
      if (!prev) return prev;
      const last = prev.points[prev.points.length - 1];
      if (last) {
        const dx = pt.x - last.x;
        const dy = pt.y - last.y;
        if (dx * dx + dy * dy < MIN_POINT_DIST * MIN_POINT_DIST) {
          return prev;
        }
      }
      return {
        ...prev,
        points: [...prev.points, pt],
      };
    });
  };

  const commitActiveStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    isErasingRef.current = false;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (activeStroke && activeStroke.points.length > 0) {
      onAddStroke(pageNumber, activeStroke);
    }
    setActiveStroke(null);
  };

  const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      preserveAspectRatio="none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={commitActiveStroke}
      onPointerCancel={commitActiveStroke}
      className={cn(
        "absolute inset-0 w-full h-full z-10 select-none",
        tool === "pointer"
          ? "pointer-events-none"
          : "pointer-events-auto touch-none",
        tool === "pen" && "cursor-crosshair",
        tool === "highlighter" && "cursor-cell",
        tool === "eraser" && "cursor-pointer",
      )}
    >
      {allStrokes.map((stroke) => {
        const d = buildSmoothSvgPath(stroke.points);
        if (!d) return null;
        const isHl = stroke.tool === "highlighter";

        // Adapt black ink on dark blackout sheet so old strokes remain readable
        const resolvedColor =
          !isHl && !isPaper && stroke.color === "#141413"
            ? "#FAFAFA"
            : !isHl && isPaper && stroke.color === "#FAFAFA"
              ? "#141413"
              : stroke.color;

        return (
          <g key={stroke.id}>
            <path
              d={d}
              fill="none"
              stroke={resolvedColor}
              strokeWidth={stroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cn(
                isHl
                  ? isPaper
                    ? "opacity-45 mix-blend-multiply"
                    : "opacity-35"
                  : "opacity-95",
              )}
            />
            {tool === "eraser" && (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(stroke.width * 2.5, 26)}
                strokeLinecap="round"
                strokeLinejoin="round"
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  onRemoveStroke(pageNumber, stroke.id);
                }}
                onPointerEnter={(ev) => {
                  if (ev.buttons === 1 || isErasingRef.current) {
                    onRemoveStroke(pageNumber, stroke.id);
                  }
                }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
