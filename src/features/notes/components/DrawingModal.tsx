import React, { useRef, useState, useEffect, useCallback } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { m, AnimatePresence } from 'framer-motion';
import { X, Save, Undo, Trash2, Eraser, Pen } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useToast } from '@/components/ui/Toast';

interface DrawingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (dataUrl: string) => void;
}

interface Point {
  x: number;
  y: number;
}

interface Path {
  points: Point[];
  color: string;
  width: number;
  isEraser: boolean;
}

const CANVAS_WIDTH = 1600;
const CANVAS_HEIGHT = 1200;
const CANVAS_BG = '#0F172A';

export function DrawingModal({ open, onOpenChange, onSave }: DrawingModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { toast } = useToast();
  const [isDrawing, setIsDrawing] = useState(false);
  const [paths, setPaths] = useState<Path[]>([]);
  const [currentPath, setCurrentPath] = useState<Path | null>(null);
  const [color, setColor] = useState('#ffffff');
  const [width, setWidth] = useState(3);
  const [isEraser, setIsEraser] = useState(false);

  // Reset strokes only when modal closes
  useEffect(() => {
    if (!open) {
      Promise.resolve().then(() => {
        setPaths([]);
        setCurrentPath(null);
        setIsDrawing(false);
      });
    }
  }, [open]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== CANVAS_WIDTH) canvas.width = CANVAS_WIDTH;
    if (canvas.height !== CANVAS_HEIGHT) canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = CANVAS_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const allPaths = currentPath ? [...paths, currentPath] : paths;

    for (const path of allPaths) {
      const first = path.points[0];
      if (!first) continue;

      const strokeColor = path.isEraser ? CANVAS_BG : path.color;

      if (path.points.length === 1) {
        ctx.fillStyle = strokeColor;
        ctx.beginPath();
        ctx.arc(first.x, first.y, Math.max(1, path.width / 2), 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < path.points.length; i++) {
        const pt = path.points[i];
        if (pt) ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = path.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }, [paths, currentPath]);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(redraw);
    return () => cancelAnimationFrame(raf);
  }, [open, redraw]);

  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    // Account for CSS object-contain letterboxing so pointer lines up with stroke
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    const drawnWidth = canvas.width * scale;
    const drawnHeight = canvas.height * scale;
    const offsetX = (rect.width - drawnWidth) / 2;
    const offsetY = (rect.height - drawnHeight) / 2;

    const x = (e.clientX - rect.left - offsetX) / scale;
    const y = (e.clientY - rect.top - offsetY) / scale;

    return {
      x: Math.max(0, Math.min(canvas.width, x)),
      y: Math.max(0, Math.min(canvas.height, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pos = getCoordinates(e);
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    setCurrentPath({
      points: [pos],
      color,
      width: isEraser ? width * 3 : width,
      isEraser,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pos = getCoordinates(e);
    if (!pos) return;
    setCurrentPath((prev) =>
      prev ? { ...prev, points: [...prev.points, pos] } : null
    );
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!isDrawing) return;
    setIsDrawing(false);
    setCurrentPath((prev) => {
      if (prev && prev.points.length > 0) {
        setPaths((existing) => [...existing, prev]);
      }
      return null;
    });
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || paths.length === 0) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSave(dataUrl);
    onOpenChange(false);
    toast('Sketch saved to note', 'success');
  };

  const colors = [
    { hex: '#ffffff', label: 'White' },
    { hex: '#94A3B8', label: 'Slate' },
    { hex: '#F87171', label: 'Red' },
    { hex: '#FBBF24', label: 'Amber' },
    { hex: '#34D399', label: 'Emerald' },
    { hex: '#60A5FA', label: 'Blue' },
    { hex: '#A78BFA', label: 'Violet' },
    { hex: '#F472B6', label: 'Pink' },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-modal-backdrop bg-bg/60 backdrop-blur-sm"
              />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <m.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="fixed inset-2 sm:inset-4 md:inset-10 z-modal bg-surface border border-border shadow-2xl rounded-2xl md:rounded-3xl flex flex-col overflow-hidden outline-none"
              >
                <div className="flex items-center justify-between gap-2 p-3 sm:p-4 border-b border-border bg-bg/30">
                  <div>
                    <Dialog.Title className="text-lg font-bold text-text">Sketch</Dialog.Title>
                    <Dialog.Description className="sr-only">
                      Draw a sketch using mouse, touch, or stylus and insert it into your note as an image.
                    </Dialog.Description>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setPaths((prev) => prev.slice(0, -1))}
                      disabled={paths.length === 0}
                      className="min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg hover:bg-bg/50 disabled:opacity-50 text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      title="Undo"
                      aria-label="Undo last stroke"
                    >
                      <Undo size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaths([])}
                      disabled={paths.length === 0}
                      className="min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg hover:bg-error/20 text-error disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      title="Clear All"
                      aria-label="Clear sketch canvas"
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="Close sketch modal"
                        className="min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg hover:bg-bg/50 text-text-3 transition-colors ml-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <X size={20} aria-hidden="true" />
                      </button>
                    </Dialog.Close>
                  </div>
                </div>

                <div className="flex-1 min-h-0 relative bg-surface overflow-hidden touch-none flex items-center justify-center">
                  <canvas
                    ref={canvasRef}
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    aria-label="Drawing canvas"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerEnd}
                    onPointerCancel={handlePointerEnd}
                    className="w-full h-full object-contain cursor-crosshair touch-none"
                  />
                </div>

                <div className="p-3 sm:p-4 border-t border-border bg-bg/30 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 md:gap-4 min-w-0">
                    <div className="flex items-center gap-1 bg-surface border border-border rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => setIsEraser(false)}
                        aria-label="Pen tool"
                        aria-pressed={!isEraser}
                        className={cn(
                          'min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          !isEraser ? 'bg-primary/20 text-primary' : 'text-text-3 hover:text-text'
                        )}
                        title="Pen"
                      >
                        <Pen size={18} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEraser(true)}
                        aria-label="Eraser tool"
                        aria-pressed={isEraser}
                        className={cn(
                          'min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          isEraser ? 'bg-primary/20 text-primary' : 'text-text-3 hover:text-text'
                        )}
                        title="Eraser"
                      >
                        <Eraser size={18} aria-hidden="true" />
                      </button>
                    </div>

                    {!isEraser && (
                      <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Pen colors">
                        {colors.map((c) => (
                          <button
                            type="button"
                            key={c.hex}
                            aria-label={`Select ${c.label} pen color`}
                            aria-pressed={color === c.hex}
                            onClick={() => setColor(c.hex)}
                            className={cn(
                              'min-w-11 min-h-11 flex items-center justify-center rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                              color === c.hex ? 'scale-110 ring-2 ring-primary' : 'hover:scale-110'
                            )}
                          >
                            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                              <circle cx="12" cy="12" r="10" fill={c.hex} stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
                            </svg>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto">
                    <label className="flex items-center gap-2 text-xs font-bold text-text-3">
                      <span>{isEraser ? 'Size' : 'Width'} {width}px</span>
                      <input
                        type="range"
                        aria-label={isEraser ? 'Eraser width' : 'Stroke width'}
                        min="1"
                        max="20"
                        value={width}
                        onChange={(e) => setWidth(parseInt(e.target.value, 10))}
                        className="w-24 md:w-32 accent-primary"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={paths.length === 0}
                      className="ml-auto min-h-11 flex items-center gap-2 px-5 py-2 bg-primary text-light-text rounded-xl font-bold text-sm hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    >
                      <Save size={16} aria-hidden="true" />
                      Insert
                    </button>
                  </div>
                </div>
              </m.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
