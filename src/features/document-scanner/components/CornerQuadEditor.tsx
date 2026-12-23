"use client";

import React, { useRef, useState, useCallback } from "react";
import { Maximize2, Sparkles } from "lucide-react";
import type { QuadCorners, ScanMode } from "@/src/lib/document-scanner-utils";
import {
  DEFAULT_SCAN_CORNERS,
  FULL_FRAME_CORNERS,
} from "@/src/lib/document-scanner-utils";

interface CornerQuadEditorProps {
  imageUrl: string;
  corners: QuadCorners;
  onChange: (corners: QuadCorners) => void;
  mode: ScanMode;
  bookSplitRatio: number;
  onAutoDetect: () => void;
  detecting?: boolean;
  disabled?: boolean;
}

const CORNER_LABELS = [
  "Top-left corner",
  "Top-right corner",
  "Bottom-right corner",
  "Bottom-left corner",
] as const;

export function CornerQuadEditor({
  imageUrl,
  corners,
  onChange,
  mode,
  bookSplitRatio,
  onAutoDetect,
  detecting = false,
  disabled = false,
}: CornerQuadEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const updateCornerFromPointer = useCallback(
    (index: number, clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

      const next: QuadCorners = [
        { ...corners[0] },
        { ...corners[1] },
        { ...corners[2] },
        { ...corners[3] },
      ];
      next[index] = { x, y };
      onChange(next);
    },
    [corners, onChange]
  );

  const handlePointerDown = (
    index: number,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingIdx(index);
    updateCornerFromPointer(index, e.clientX, e.clientY);
  };

  const handlePointerMove = (
    index: number,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (draggingIdx !== index || disabled) return;
    updateCornerFromPointer(index, e.clientX, e.clientY);
  };

  const handlePointerUp = (
    index: number,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (draggingIdx === index) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }
      setDraggingIdx(null);
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLButtonElement>
  ) => {
    if (disabled) return;
    const step = e.shiftKey ? 0.04 : 0.01;
    let dx = 0;
    let dy = 0;
    if (e.key === "ArrowLeft") dx = -step;
    else if (e.key === "ArrowRight") dx = step;
    else if (e.key === "ArrowUp") dy = -step;
    else if (e.key === "ArrowDown") dy = step;
    else return;

    e.preventDefault();
    const cur = corners[index]!;
    const next: QuadCorners = [
      { ...corners[0] },
      { ...corners[1] },
      { ...corners[2] },
      { ...corners[3] },
    ];
    next[index] = {
      x: Math.max(0, Math.min(1, cur.x + dx)),
      y: Math.max(0, Math.min(1, cur.y + dy)),
    };
    onChange(next);
  };

  const polygonPoints = corners
    .map((c) => `${(c.x * 100).toFixed(2)},${(c.y * 100).toFixed(2)}`)
    .join(" ");

  // Interpolated top and bottom split points along the quad for Book mode gutter preview
  const splitTopX =
    (corners[0].x + (corners[1].x - corners[0].x) * bookSplitRatio) * 100;
  const splitTopY =
    (corners[0].y + (corners[1].y - corners[0].y) * bookSplitRatio) * 100;
  const splitBotX =
    (corners[3].x + (corners[2].x - corners[3].x) * bookSplitRatio) * 100;
  const splitBotY =
    (corners[3].y + (corners[2].y - corners[3].y) * bookSplitRatio) * 100;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-text-3">
          Drag the 4 corner handles (or focus + arrow keys) to align the page edges.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onAutoDetect}
            disabled={disabled || detecting}
            className="min-h-11 px-3 py-1.5 rounded-xl bg-blue/10 text-blue hover:bg-blue/20 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{detecting ? "Detecting..." : "Auto-Detect Edges"}</span>
          </button>
          <button
            type="button"
            onClick={() => onChange(FULL_FRAME_CORNERS)}
            disabled={disabled}
            className="min-h-11 px-3 py-1.5 rounded-xl bg-bg border border-border text-text-2 hover:border-blue hover:text-blue text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Full Frame</span>
          </button>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_SCAN_CORNERS)}
            disabled={disabled}
            className="min-h-11 px-3 py-1.5 rounded-xl bg-bg border border-border text-text-3 hover:border-blue hover:text-blue text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            Reset Inset
          </button>
        </div>
      </div>

      <div className="flex justify-center bg-black/90 rounded-2xl p-2 sm:p-4 overflow-hidden">
        <div
          ref={containerRef}
          className="relative inline-block max-w-full select-none touch-none"
        >
          <img
            src={imageUrl}
            alt="Captured frame for corner alignment"
            className="block max-h-[420px] w-auto max-w-full rounded-lg pointer-events-none"
            draggable={false}
          />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <polygon
              points={polygonPoints}
              fill="rgba(79, 70, 229, 0.14)"
              stroke="#4F46E5"
              strokeWidth="0.7"
            />
            {mode === "book" && (
              <line
                x1={splitTopX}
                y1={splitTopY}
                x2={splitBotX}
                y2={splitBotY}
                stroke="#22C55E"
                strokeWidth="0.8"
                strokeDasharray="2 1.5"
              />
            )}
          </svg>

          {corners.map((corner, idx) => (
            <button
              key={CORNER_LABELS[idx]}
              type="button"
              aria-label={CORNER_LABELS[idx]}
              disabled={disabled}
              onPointerDown={(e) => handlePointerDown(idx, e)}
              onPointerMove={(e) => handlePointerMove(idx, e)}
              onPointerUp={(e) => handlePointerUp(idx, e)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              style={{
                left: `${corner.x * 100}%`,
                top: `${corner.y * 100}%`,
                transform: "translate(-50%, -50%)",
              }}
              className="absolute min-w-11 min-h-11 flex items-center justify-center cursor-move focus-visible:outline-none group"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 border-white shadow-md transition-transform ${
                  draggingIdx === idx
                    ? "bg-blue scale-125"
                    : "bg-blue/90 group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-white group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-black"
                }`}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
