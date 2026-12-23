"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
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
import {
  Camera,
  ArrowUp,
  ArrowDown,
  RotateCw,
  Trash2,
  Download,
  FileImage,
  GripVertical,
  X,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

import { useObjectUrlManager } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { StatusBadge, StatusType } from "@/components/system/StatusBadge";
import { ProgressBar } from "@/components/ui/Progress";
import { useToast } from "@/components/ui/Toast";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";
import { useWorkflowInput } from "@/src/lib/hooks/useWorkflowInput";
import { useWorkflowStore } from "@/src/store/useWorkflowStore";
import { formatError } from "@/src/lib/formatError";
import { cn } from "@/src/lib/utils";
import {
  type PdfPageSize,
  type PdfPageOrientation,
  type PdfPageMargin,
  type PdfImageInput,
  validateImageFileForPdf,
  generateItemId,
  detectImageFormatFromBytes,
  getJpegExifOrientation,
  normalizeRotationDegrees,
  rasterizeImageForPdf,
} from "@/src/lib/pdf-image-utils";

export interface ImageItem {
  id: string;
  name: string;
  file: File;
  url: string;
  rotation: 0 | 90 | 180 | 270;
}

interface PdfResult {
  url: string;
  blob: Blob;
  filename: string;
  pageCount: number;
  sizeBytes: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface SortableImageCardProps {
  item: ImageItem;
  index: number;
  total: number;
  disabled: boolean;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
}

function SortableImageCard({
  item,
  index,
  total,
  disabled,
  onMoveUp,
  onMoveDown,
  onRotate,
  onRemove,
}: SortableImageCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative group bg-bg border border-border rounded-2xl overflow-hidden flex flex-col transition-shadow",
        isDragging ? "z-above shadow-xl ring-2 ring-blue" : "z-base"
      )}
    >
      <div className="relative h-32 w-full bg-surface-elevated overflow-hidden flex items-center justify-center">
        <img
          src={item.url}
          alt={`Page ${index + 1}: ${item.name}`}
          className="max-h-full max-w-full object-contain transition-transform duration-200"
          style={
            item.rotation !== 0
              ? { transform: `rotate(${item.rotation}deg)` }
              : undefined
          }
        />

        <span
          className="absolute top-2 left-2 bg-blue text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow-sm"
          aria-hidden="true"
        >
          {index + 1}
        </span>

        <button
          type="button"
          {...attributes}
          {...listeners}
          disabled={disabled}
          aria-label={`Drag to reorder ${item.name}`}
          className="absolute top-1 right-1 min-w-11 min-h-11 flex items-center justify-center rounded-xl bg-surface/85 backdrop-blur-sm border border-border/60 text-text-3 hover:text-blue cursor-grab active:cursor-grabbing disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-2.5 pt-2">
        <p className="text-xs font-medium text-text-2 truncate" title={item.name}>
          {item.name}
        </p>
        <p className="text-xs text-text-4 tabular-nums">
          {formatBytes(item.file.size)}
          {item.rotation !== 0 ? ` · ${item.rotation}°` : ""}
        </p>
      </div>

      <div className="p-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center">
          <button
            type="button"
            aria-label={`Move ${item.name} earlier`}
            onClick={() => onMoveUp(index)}
            disabled={disabled || index === 0}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <ArrowUp className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move ${item.name} later`}
            onClick={() => onMoveDown(index)}
            disabled={disabled || index === total - 1}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center">
          <button
            type="button"
            aria-label={`Rotate ${item.name} 90 degrees clockwise`}
            onClick={() => onRotate(item.id)}
            disabled={disabled}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Remove ${item.name}`}
            onClick={() => onRemove(item.id)}
            disabled={disabled}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-error/80 hover:text-error hover:bg-error/10 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ImageToPdfClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [images, setImages] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<PdfPageSize>("fit");
  const [orientation, setOrientation] = useState<PdfPageOrientation>("auto");
  const [margin, setMargin] = useState<PdfPageMargin>("none");

  const [status, setStatus] = useState<StatusType>("idle");
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressMessage, setProgressMessage] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [result, setResult] = useState<PdfResult | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Cleanup any in-flight worker task on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const clearResult = useCallback(() => {
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  }, [revokeUrl]);

  const addImages = useCallback(
    (fl: FileList | File[] | null) => {
      if (!fl) return;
      const files = Array.from(fl);
      if (files.length === 0) return;

      const validItems: ImageItem[] = [];
      let firstError = "";

      for (const file of files) {
        const validation = validateImageFileForPdf(file);
        if (!validation.valid) {
          if (!firstError && validation.error) firstError = validation.error;
          toast(validation.error || `Invalid file: ${file.name}`, "error");
          continue;
        }
        validItems.push({
          id: generateItemId(),
          name: file.name,
          file,
          url: createUrl(file),
          rotation: 0,
        });
      }

      if (firstError && validItems.length === 0) {
        setError(firstError);
      } else if (validItems.length > 0) {
        setError("");
        clearResult();
        setStatus("idle");
        setImages((prev) => [...prev, ...validItems]);
      }
    },
    [clearResult, createUrl, toast]
  );

  useWorkflowInput(addImages);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setImages((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return items;
        return arrayMove(items, oldIndex, newIndex);
      });
      clearResult();
      setStatus("idle");
    }
  }, [clearResult]);

  const moveUp = useCallback((index: number) => {
    if (index <= 0) return;
    setImages((prev) => arrayMove(prev, index, index - 1));
    clearResult();
    setStatus("idle");
  }, [clearResult]);

  const moveDown = useCallback((index: number) => {
    setImages((prev) => {
      if (index < 0 || index >= prev.length - 1) return prev;
      return arrayMove(prev, index, index + 1);
    });
    clearResult();
    setStatus("idle");
  }, [clearResult]);

  const rotateItem = useCallback((id: string) => {
    setImages((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              rotation: (((item.rotation + 90) % 360) as 0 | 90 | 180 | 270),
            }
          : item
      )
    );
    clearResult();
    setStatus("idle");
  }, [clearResult]);

  const removeItem = useCallback(
    (id: string) => {
      setImages((prev) => {
        const target = prev.find((item) => item.id === id);
        if (target) revokeUrl(target.url);
        return prev.filter((item) => item.id !== id);
      });
      clearResult();
    },
    [clearResult, revokeUrl]
  );

  const clearAll = useCallback(() => {
    setImages((prev) => {
      prev.forEach((img) => revokeUrl(img.url));
      return [];
    });
    clearResult();
    setError("");
    setStatus("idle");
    setProgressPercent(0);
    setProgressMessage("");
  }, [clearResult, revokeUrl]);

  const triggerDownload = useCallback((url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const cancelConversion = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const convert = useCallback(async () => {
    if (images.length === 0) {
      setError("Please add at least one image.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearResult();
    setError("");
    setStatus("processing");
    setProgressPercent(0);
    setProgressMessage("Preparing images...");

    try {
      const canRasterizeInWorker = typeof OffscreenCanvas !== "undefined";
      const workerInputs: PdfImageInput[] = [];

      for (let i = 0; i < images.length; i++) {
        if (controller.signal.aborted) {
          throw new Error("Task cancelled");
        }
        const item = images[i]!;
        const rawBuffer = await item.file.arrayBuffer();
        const bytes = new Uint8Array(rawBuffer);
        const format = detectImageFormatFromBytes(bytes, item.file.type);
        const rotation = normalizeRotationDegrees(item.rotation);

        const needsRasterize =
          rotation !== 0 ||
          (format !== "png" &&
            !(format === "jpeg" && getJpegExifOrientation(bytes) === 1));

        if (!canRasterizeInWorker && needsRasterize) {
          setProgressMessage(`Normalizing image ${i + 1} of ${images.length}...`);
          const normalized = await rasterizeImageForPdf(
            rawBuffer,
            item.file.type,
            rotation
          );
          workerInputs.push({
            buffer: normalized.buffer,
            mime: normalized.mime,
            rotation: 0,
          });
        } else {
          workerInputs.push({
            buffer: rawBuffer,
            mime: item.file.type || (format !== "unknown" ? `image/${format}` : "image/jpeg"),
            rotation,
          });
        }
      }

      const { workerManager } = await import("@/src/workers/manager");
      const bytes = await workerManager.convertImagesToPdf(
        workerInputs,
        pageSize,
        (p) => {
          if (typeof p.percent === "number") setProgressPercent(p.percent);
          if (p.message) setProgressMessage(p.message);
        },
        controller.signal,
        { orientation, margin }
      );

      if (controller.signal.aborted) {
        throw new Error("Task cancelled");
      }

      const pdfBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer;
      const blob = new Blob([pdfBuffer], { type: "application/pdf" });
      const url = createUrl(blob);
      resultUrlRef.current = url;

      const filename = "images.pdf";
      setResult({
        url,
        blob,
        filename,
        pageCount: images.length,
        sizeBytes: blob.size,
      });
      setStatus("complete");
      setProgressPercent(100);
      setProgressMessage("PDF ready");

      triggerDownload(url, filename);
      toast(`Created ${images.length}-page PDF (${formatBytes(blob.size)})`, "success");

      useWorkflowStore.getState().syncToolOutput("image-to-pdf", [
        { blob, name: filename, type: "pdf" },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "Task cancelled" || controller.signal.aborted) {
        setStatus("cancelled");
        setError("PDF conversion was cancelled.");
        setProgressMessage("Cancelled");
        toast("Conversion cancelled", "info");
      } else {
        setStatus("error");
        const friendly = formatError(err);
        setError(friendly);
        setProgressMessage("");
        toast(friendly, "error");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    clearResult,
    createUrl,
    images,
    margin,
    orientation,
    pageSize,
    toast,
    triggerDownload,
  ]);

  const isProcessing = status === "processing";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PrivacyBadge message="Local processing – No files uploaded to servers" />
        <StatusBadge
          status={status}
          {...(progressMessage ? { label: progressMessage } : {})}
        />
      </div>

      <DropZone
        onFilesSelected={addImages}
        accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif"
        multiple
        title="Drop images here or click to select"
        description="Supports JPG, PNG, WebP, GIF, BMP, and AVIF with automatic EXIF orientation"
        icon={<FileImage className="w-8 h-8" aria-hidden="true" />}
      />

      {/* Lightweight integration with the dedicated Document & Book Scanner */}
      <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue/10 text-blue shrink-0">
            <Camera className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-text">
              Scanning paper documents or book pages?
            </p>
            <p className="text-xs text-text-3">
              Use the dedicated Document &amp; Book Scanner for multi-shot camera capture, perspective crop, 2-page book split, and scan filters.
            </p>
          </div>
        </div>
        <Link
          href="/pdf-tools/document-scanner/"
          className="min-h-11 px-4 py-2.5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue/10 text-blue hover:bg-blue/20 text-sm font-semibold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
        >
          <span>Open Camera Scanner</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {images.length > 0 && (
        <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider">
              Pages ({images.length}) — drag or use arrows to reorder
            </h2>
            <button
              type="button"
              onClick={clearAll}
              disabled={isProcessing}
              className="min-h-11 px-3 rounded-xl text-xs text-error hover:bg-error/10 font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              Clear all
            </button>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={images.map((img) => img.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {images.map((img, i) => (
                  <SortableImageCard
                    key={img.id}
                    item={img}
                    index={i}
                    total={images.length}
                    disabled={isProcessing}
                    onMoveUp={moveUp}
                    onMoveDown={moveDown}
                    onRotate={rotateItem}
                    onRemove={removeItem}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* Page Layout Options */}
      <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-text-2">Page Size</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Page Size">
            {(
              [
                { id: "fit", label: "Fit Image" },
                { id: "a4", label: "A4" },
                { id: "letter", label: "Letter" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  setPageSize(opt.id);
                  clearResult();
                  setStatus("idle");
                }}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
                  pageSize === opt.id
                    ? "bg-blue text-white"
                    : "bg-bg border border-border text-text-3 hover:border-blue hover:text-blue"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-text-2">
            Orientation
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Orientation">
            {(
              [
                { id: "auto", label: "Auto" },
                { id: "portrait", label: "Portrait" },
                { id: "landscape", label: "Landscape" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isProcessing || pageSize === "fit"}
                onClick={() => {
                  setOrientation(opt.id);
                  clearResult();
                  setStatus("idle");
                }}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
                  orientation === opt.id && pageSize !== "fit"
                    ? "bg-blue text-white"
                    : "bg-bg border border-border text-text-3 hover:border-blue hover:text-blue"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {pageSize === "fit" && (
            <p className="text-xs text-text-4">
              Matched to each image&apos;s dimensions in Fit mode.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-text-2">Margin</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Page Margin">
            {(
              [
                { id: "none", label: "None" },
                { id: "small", label: "Small" },
                { id: "medium", label: "Medium" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  setMargin(opt.id);
                  clearResult();
                  setStatus("idle");
                }}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
                  margin === opt.id
                    ? "bg-blue text-white"
                    : "bg-bg border border-border text-text-3 hover:border-blue hover:text-blue"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isProcessing && (
        <div className="bg-surface border border-border p-4 rounded-2xl space-y-2" aria-live="polite">
          <div className="flex items-center justify-between text-xs font-semibold text-text-2">
            <span>{progressMessage || "Creating PDF..."}</span>
            <span className="tabular-nums">{progressPercent}%</span>
          </div>
          <ProgressBar progress={progressPercent} />
        </div>
      )}

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="p-4 bg-error/10 border border-error/25 rounded-xl text-error text-sm font-medium"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={convert}
          disabled={images.length === 0 || isProcessing}
          className="flex-1 min-h-12 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:opacity-95 active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue focus-visible:ring-offset-2"
        >
          {isProcessing
            ? "Creating PDF…"
            : `Convert ${images.length} image${images.length !== 1 ? "s" : ""} to PDF`}
        </button>

        {isProcessing && (
          <button
            type="button"
            onClick={cancelConversion}
            className="min-h-12 px-6 py-4 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20 transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        )}
      </div>

      {result && (
        <div
          aria-live="polite"
          className="bg-success/5 border border-success/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-success shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold text-text text-sm tabular-nums">
                PDF created ({result.pageCount} page{result.pageCount !== 1 ? "s" : ""} · {formatBytes(result.sizeBytes)})
              </p>
              <p className="text-xs text-text-3">
                Processed locally in your browser. Click below if your download did not start automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload(result.url, result.filename)}
            className="min-h-11 px-5 py-2.5 bg-success text-white font-semibold rounded-xl hover:opacity-95 inline-flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
        </div>
      )}

      <WorkflowSuggestions />
    </div>
  );
}
