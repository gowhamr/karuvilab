"use client";

import React, { useState, useRef, useEffect } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { PdfPagePreview } from "@/components/ui/PdfPagePreview";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { formatError } from "@/src/lib/formatError";
import { logger } from "@/src/lib/logger";
import { useProgress } from "@/src/contexts/ProgressContext";
import { File as FileIcon, RotateCw, Trash2, CheckCircle2, ArrowLeftRight } from "lucide-react";
import { cn } from "@/src/lib/utils";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export type AdvancedMode = 'organize' | 'reorder' | 'move' | 'rotate' | 'delete-blank' | 'reverse';

interface PageItem {
  id: string;
  originalIndex: number;
  rotation: number;
  isDeleted: boolean;
}

interface PdfOrganizerProps {
  mode: AdvancedMode;
  toolId: string;
  title: string;
  description: string;
  actionLabel: string;
}

function SortablePageItem({
  page,
  file,
  mode,
  onRotate,
  onDelete,
  onToggleSelect,
  isSelected
}: {
  page: PageItem;
  file: File;
  mode: AdvancedMode;
  onRotate: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleSelect: (id: string) => void;
  isSelected: boolean;
}) {
  const dragDisabled = mode === 'rotate' || mode === 'delete-blank';
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ 
    id: page.id,
    disabled: dragDisabled
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (page.isDeleted && mode === 'delete-blank') return null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative aspect-[1/1.4] rounded-xl border-2 overflow-hidden transition-all select-none group",
        isDragging ? "z-above opacity-50 scale-105 shadow-xl border-primary" : "z-base border-border bg-elevated hover:border-primary/30",
        isSelected && mode === 'rotate' ? "border-primary bg-primary/5" : ""
      )}
      {...(!dragDisabled ? attributes : {})}
      {...(!dragDisabled ? listeners : {})}
    >
      <div className="absolute inset-0 pointer-events-none p-2 flex flex-col z-above">
        <div className="flex justify-between items-start">
          <span className="text-xs font-black px-2 py-0.5 rounded-full backdrop-blur-md bg-elevated/90 text-text-3 shadow-sm">
            {page.originalIndex}
          </span>
          {isSelected && mode === 'rotate' && (
            <div className="bg-primary text-white rounded-full p-0.5 shadow-sm">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          )}
        </div>
      </div>

      {mode === 'rotate' ? (
        <button
          type="button"
          onClick={() => onToggleSelect(page.id)}
          aria-pressed={isSelected}
          aria-label={`Select page ${page.originalIndex} (${page.rotation} degrees)`}
          className="w-full h-full flex items-center justify-center opacity-90 overflow-hidden relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div style={{ transform: `rotate(${page.rotation}deg)`, transition: 'transform 0.3s' }}>
            <PdfPagePreview file={file} pageIndex={page.originalIndex} width={150} />
          </div>
        </button>
      ) : (
        <div className="w-full h-full flex items-center justify-center opacity-90 overflow-hidden relative">
          <div style={{ transform: `rotate(${page.rotation}deg)`, transition: 'transform 0.3s' }}>
            <PdfPagePreview file={file} pageIndex={page.originalIndex} width={150} />
          </div>
        </div>
      )}
      
      {/* Overlay Actions */}
      {(mode === 'organize' || mode === 'reorder' || mode === 'move' || mode === 'reverse') && !isDragging && (
        <div className="absolute inset-0 bg-surface/50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2 z-sidebar pointer-events-none">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRotate(page.id); }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`Rotate page ${page.originalIndex} clockwise`}
            className="min-w-11 min-h-11 p-2 bg-surface rounded-full shadow-md text-text hover:text-primary hover:scale-105 transition-transform pointer-events-auto flex items-center justify-center"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(page.id); }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`Remove page ${page.originalIndex}`}
            className="min-w-11 min-h-11 p-2 bg-surface rounded-full shadow-md text-text hover:text-error hover:scale-105 transition-transform pointer-events-auto flex items-center justify-center"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export function PdfOrganizer({ mode, title, description, actionLabel }: PdfOrganizerProps) {
  const { createUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [selectedPages, setSelectedPages] = useState<Set<string>>(new Set());
  
  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleFiles = async (files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setError("");
    setStatusMessage("");
    setPages([]);
    setSelectedPages(new Set());
    
    try {
      const buffer = await f.arrayBuffer();
      setFileBuffer(buffer);
      const count = await workerManager.getPdfPageCount(buffer.slice(0));
      
      let newPages = Array.from({ length: count }).map((_, i) => ({
        id: `page-${i + 1}`,
        originalIndex: i + 1,
        rotation: 0,
        isDeleted: false
      }));

      if (mode === 'reverse') {
        newPages = [...newPages].reverse();
        setStatusMessage(`Reversed all ${count} pages automatically. Drag any page to fine-tune before exporting.`);
      }
      
      setPages(newPages);

      if (mode === 'delete-blank') {
        await detectBlankPages(buffer.slice(0), newPages);
      }
    } catch {
      setError("Failed to read PDF file.");
    }
  };

  const detectBlankPages = async (buffer: ArrayBuffer, initialPages: PageItem[]) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Detecting blank pages...");
    setProgress(0);
    let doc: { numPages: number; getPage: (n: number) => Promise<any>; destroy?: () => Promise<void> } | null = null;

    try {
      const pdfjsLib = await import("pdfjs-dist");
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
      const version = pdfjsLib.version || '6.2.108';
      const workerUrl = typeof window !== 'undefined' 
        ? `${window.location.origin}${basePath}/pdf.worker.min.mjs?v=${version}` 
        : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
      if (pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      const libDefault = (pdfjsLib as unknown as { default?: { GlobalWorkerOptions?: { workerSrc: string } } }).default;
      if (libDefault?.GlobalWorkerOptions) {
        libDefault.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      const activeDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
      doc = activeDoc;
      
      let deletedCount = 0;
      const updatedPages = [...initialPages];

      for (let i = 1; i <= activeDoc.numPages; i++) {
        if (controller.signal.aborted) throw new Error("Task cancelled");
        const page = await activeDoc.getPage(i);
        const text = await page.getTextContent();
        
        if (text.items.length === 0) {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            const viewport = page.getViewport({ scale: 0.1 });
            canvas.width = Math.max(1, Math.floor(viewport.width));
            canvas.height = Math.max(1, Math.floor(viewport.height));
            await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise;
            
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)?.data;
            if (imgData) {
              let isBlank = true;
              for (let j = 0; j < imgData.length; j += 4) {
                if ((imgData[j] ?? 255) < 250 || (imgData[j + 1] ?? 255) < 250 || (imgData[j + 2] ?? 255) < 250) {
                  isBlank = false;
                  break;
                }
              }
              if (isBlank && updatedPages[i - 1]) {
                updatedPages[i - 1] = { ...updatedPages[i - 1]!, isDeleted: true };
                deletedCount++;
              }
            }
          }
        }
        setProgress(Math.round((i / activeDoc.numPages) * 100));
        await new Promise((r) => setTimeout(r, 0));
      }
      
      setPages(updatedPages);
      if (deletedCount === 0) {
        setStatusMessage("No blank pages detected.");
      } else {
        setStatusMessage(`Detected and staged ${deletedCount} blank page${deletedCount === 1 ? '' : 's'} for removal. Click Export to download.`);
      }
      finishProcessing(true);
    } catch (e: unknown) {
      logger.error("Blank page detection failed", { error: e });
      const err = e instanceof Error ? e : new Error("Failed to detect blank pages.");
      if (err.message !== "Task cancelled") {
        setError("Failed to detect blank pages. You can still review pages manually.");
      }
      finishProcessing(false, err);
    } finally {
      if (doc?.destroy) {
        try { await doc.destroy(); } catch { /* ignore */ }
      }
      abortControllerRef.current = null;
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPages((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const rotatePage = (id: string) => {
    setPages(prev => prev.map(p => p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p));
  };

  const deletePage = (id: string) => {
    setPages(prev => prev.filter(p => p.id !== id));
  };

  const reverseOrder = () => {
    setPages(prev => [...prev].reverse());
  };

  const toggleSelect = (id: string) => {
    setSelectedPages(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rotateSelected = () => {
    setPages(prev => prev.map(p => selectedPages.has(p.id) ? { ...p, rotation: (p.rotation + 90) % 360 } : p));
  };

  const processPdf = async () => {
    if (!fileBuffer || !file) return;

    const finalPages = pages.filter(p => !p.isDeleted);
    if (finalPages.length === 0) {
      setError("Cannot create an empty PDF.");
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Processing PDF...");
    setProgress(0);
    setError("");

    try {
      const pagesState = finalPages.map(p => ({
        originalIndex: p.originalIndex,
        rotation: p.rotation
      }));

      const outBytes = await workerManager.exportPdfEditor(
        fileBuffer.slice(0),
        pagesState,
        [],
        (p) => {
          setStage(p.message || "Processing...");
          setProgress(p.percent);
        },
        controller.signal
      );

      const blob = new Blob([outBytes as BlobPart], { type: "application/pdf" });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${file.name.replace(/\.pdf$/i, "")}-${mode}.pdf`;
      a.click();
      finishProcessing(true);
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error(formatError(e));
      if (err.message !== "Task cancelled") {
        setError(formatError(err));
      }
      finishProcessing(false, err);
    } finally {
      abortControllerRef.current = null;
    }
  };

  return (
    <div className="space-y-8">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      {!file ? (
        <DropZone
          onFilesSelected={handleFiles}
          accept=".pdf,application/pdf"
          multiple={false}
          title={title}
          description={description}
          icon={<div className="text-4xl">🗂️</div>}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between bg-surface border border-border p-4 rounded-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 text-primary flex items-center justify-center rounded-xl">
                <FileIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-bold text-sm text-text truncate max-w-48 md:max-w-md">{file.name}</p>
                <p className="text-xs text-text-4 font-bold tracking-wider uppercase">{pages.filter(p => !p.isDeleted).length} pages</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setFileBuffer(null);
                setPages([]);
                setSelectedPages(new Set());
                setError("");
                setStatusMessage("");
              }}
              disabled={progressState.isProcessing}
              className="min-h-11 px-3 text-xs font-bold uppercase tracking-widest text-text-4 hover:text-error transition-colors disabled:opacity-50"
            >
              Change File
            </button>
          </div>

          <div className="bg-surface border border-border p-6 rounded-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-lg tracking-tight text-text">
                  {mode === 'rotate' ? "Select Pages to Rotate" : mode === 'reverse' ? "Reversed Page Preview" : "Organize Pages"}
                </h3>
                <p className="text-xs font-medium text-text-4 mt-1">
                  {mode === 'rotate'
                    ? "Select pages and apply a 90° clockwise rotation to them together."
                    : mode === 'reverse'
                    ? "Pages are reversed from last to first. Drag any card to adjust or click Reverse Order again."
                    : "Drag and drop cards to reorder, or focus/hover a page to rotate or remove it."}
                </p>
              </div>
              {mode === 'rotate' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={rotateSelected}
                    disabled={selectedPages.size === 0}
                    className="min-h-11 text-xs font-bold uppercase text-white bg-primary px-4 py-2 rounded-lg hover:scale-105 transition-all disabled:opacity-50 flex items-center gap-2"
                  >
                    <RotateCw className="w-3.5 h-3.5" /> Rotate Selected
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPages(new Set())}
                    className="min-h-11 text-xs font-bold uppercase text-text-3 bg-bg border border-border px-3 py-2 rounded-lg hover:bg-elevated transition-colors"
                  >
                    Clear
                  </button>
                </div>
              )}
              {(mode === 'reverse' || mode === 'reorder' || mode === 'organize') && (
                <button
                  type="button"
                  onClick={reverseOrder}
                  disabled={pages.length < 2 || progressState.isProcessing}
                  className="min-h-11 text-xs font-bold uppercase text-primary bg-primary/10 border border-primary/20 px-4 py-2 rounded-lg hover:bg-primary/20 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Reverse Order
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 max-h-96 overflow-y-auto p-2">
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={pages.map(p => p.id)} strategy={rectSortingStrategy}>
                  {pages.map((page) => (
                    <SortablePageItem 
                      key={page.id} 
                      page={page} 
                      file={file} 
                      mode={mode}
                      onRotate={rotatePage}
                      onDelete={deletePage}
                      onToggleSelect={toggleSelect}
                      isSelected={selectedPages.has(page.id)}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            </div>
          </div>

          {statusMessage && (
            <div role="status" aria-live="polite" className="p-4 border rounded-2xl text-xs font-bold uppercase tracking-wider text-center bg-success/10 border-success/20 text-success">
              {statusMessage}
            </div>
          )}

          {error && (
            <div role="alert" className="p-4 border rounded-2xl text-xs font-bold uppercase tracking-wider text-center bg-error/10 border-error/20 text-error">
              {error}
            </div>
          )}

          <div className="flex gap-4">
            {!progressState.isProcessing ? (
              <button
                type="button"
                onClick={processPdf}
                className="flex-1 min-h-12 py-4 bg-primary text-white font-black rounded-xl hover:scale-101 active:scale-98 transition-all shadow-lg shadow-primary/20"
              >
                {actionLabel}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="flex-1 min-h-12 py-4 bg-error/10 text-error border border-error/20 font-black rounded-xl hover:bg-error/20 transition-all uppercase tracking-widest text-sm"
              >
                Cancel Processing
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
