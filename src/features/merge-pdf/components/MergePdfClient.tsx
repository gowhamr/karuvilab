"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { ArrowUp, ArrowDown, Trash2, GripVertical, CheckCircle2, Download } from "lucide-react";
import { workerManager } from "@/src/workers/manager";
import { useProgress } from "@/src/contexts/ProgressContext";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useToast } from "@/components/ui/Toast";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { formatError } from "@/src/lib/formatError";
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
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useWorkflowStore } from "@/src/store/useWorkflowStore";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";
import { useWorkflowInput } from "@/src/lib/hooks/useWorkflowInput";

interface PdfFile {
  id: string;
  name: string;
  file: File;
}

interface MergeResult {
  url: string;
  filename: string;
  sizeBytes: number;
  fileCount: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function SortableFileItem({
  f,
  i,
  disabled,
  removeFile,
  moveUp,
  moveDown,
  totalFiles,
}: {
  f: PdfFile;
  i: number;
  disabled: boolean;
  removeFile: (id: string) => void;
  moveUp: (i: number) => void;
  moveDown: (i: number) => void;
  totalFiles: number;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: f.id, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 sm:gap-3 bg-bg border border-border rounded-xl px-3 py-2.5 relative",
        isDragging ? "z-above shadow-lg ring-2 ring-blue" : "z-base"
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={`Drag to reorder ${f.name}`}
        className="min-w-11 min-h-11 flex items-center justify-center rounded-lg cursor-grab active:cursor-grabbing text-text-3 hover:text-text disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        <GripVertical className="w-5 h-5" aria-hidden="true" />
      </button>

      <span className="text-xs font-bold text-text-4 w-5 text-center tabular-nums">
        {i + 1}
      </span>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          aria-label={`Move ${f.name} up`}
          onClick={() => moveUp(i)}
          disabled={disabled || i === 0}
          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Move ${f.name} down`}
          onClick={() => moveDown(i)}
          disabled={disabled || i === totalFiles - 1}
          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <ArrowDown className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="flex-1 font-medium text-sm truncate text-text" title={f.name}>
        {f.name}
      </p>
      <p className="text-xs text-text-4 tabular-nums shrink-0">
        {formatBytes(f.file.size)}
      </p>

      <button
        type="button"
        aria-label={`Remove ${f.name}`}
        onClick={() => removeFile(f.id)}
        disabled={disabled}
        className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-error/80 hover:text-error hover:bg-error/10 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function MergePdfClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [files, setFiles] = useState<PdfFile[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MergeResult | null>(null);

  const {
    state: progressState,
    startProcessing,
    setStage,
    setProgress,
    finishProcessing,
  } = useProgress();

  const abortControllerRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);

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

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        setFiles((items) => {
          const oldIndex = items.findIndex((item) => item.id === active.id);
          const newIndex = items.findIndex((item) => item.id === over.id);
          if (oldIndex === -1 || newIndex === -1) return items;
          return arrayMove(items, oldIndex, newIndex);
        });
        clearResult();
      }
    },
    [clearResult]
  );

  const addFiles = useCallback(
    (fl: FileList | File[] | null) => {
      if (!fl) return;
      const MAX_FILE_SIZE = 100 * 1024 * 1024;
      const validFiles: PdfFile[] = [];

      Array.from(fl).forEach((f) => {
        if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
          toast(`Invalid file type: ${f.name}. Only PDFs are allowed.`, "error");
          return;
        }
        if (f.size > MAX_FILE_SIZE) {
          toast(`File too large: ${f.name}. Maximum size is 100MB.`, "error");
          return;
        }
        validFiles.push({ id: crypto.randomUUID(), name: f.name, file: f });
      });

      if (validFiles.length > 0) {
        setError("");
        clearResult();
        setFiles((prev) => [...prev, ...validFiles]);
      }
    },
    [clearResult, toast]
  );

  useWorkflowInput(addFiles);

  const removeFile = useCallback(
    (id: string) => {
      setFiles((f) => f.filter((file) => file.id !== id));
      clearResult();
      setError("");
    },
    [clearResult]
  );

  const clearAll = useCallback(() => {
    setFiles([]);
    clearResult();
    setError("");
  }, [clearResult]);

  const moveUp = useCallback(
    (i: number) => {
      if (i <= 0) return;
      setFiles((f) => arrayMove(f, i, i - 1));
      clearResult();
    },
    [clearResult]
  );

  const moveDown = useCallback(
    (i: number) => {
      setFiles((f) => {
        if (i < 0 || i >= f.length - 1) return f;
        return arrayMove(f, i, i + 1);
      });
      clearResult();
    },
    [clearResult]
  );

  const triggerDownload = useCallback((url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const merge = useCallback(async () => {
    if (files.length < 2) {
      setError("Please add at least 2 PDF files to merge.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearResult();
    setError("");

    const totalSize = files.reduce((acc, f) => acc + f.file.size, 0);
    const isLarge = totalSize > 30 * 1024 * 1024;

    startProcessing("heavy");
    setStage(
      isLarge
        ? "Large files detected. Merging sequentially to save memory..."
        : "Preparing files..."
    );
    setProgress(0);

    if (isLarge && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) {
      setStage("Processing >30MB on mobile. Please keep the app open...");
    }

    try {
      const bytes = await workerManager.mergePdfs(
        files.map((f) => f.file),
        (p) => {
          setStage(p.message || "Merging...");
          setProgress(p.percent);
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        throw new Error("Task cancelled");
      }

      const blob = new Blob([bytes as unknown as BlobPart], {
        type: "application/pdf",
      });
      const url = createUrl(blob);
      resultUrlRef.current = url;
      const filename = "merged.pdf";

      triggerDownload(url, filename);
      setResult({
        url,
        filename,
        sizeBytes: blob.size,
        fileCount: files.length,
      });

      useWorkflowStore.getState().syncToolOutput("merge-pdf", [
        {
          blob,
          name: filename,
          type: "pdf",
        },
      ]);

      finishProcessing(true);
      toast(`Merged ${files.length} PDFs (${formatBytes(blob.size)})`, "success");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === "Task cancelled" || (e instanceof Error && e.name === "AbortError")) {
        setError("Merge cancelled.");
        finishProcessing(false, new Error("Merge cancelled."));
      } else {
        const friendly = formatError(e);
        setError(friendly);
        finishProcessing(false, new Error(friendly));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    clearResult,
    createUrl,
    files,
    finishProcessing,
    setProgress,
    setStage,
    startProcessing,
    toast,
    triggerDownload,
  ]);

  const cancelMerge = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      <DropZone
        onFilesSelected={addFiles}
        accept=".pdf,application/pdf"
        multiple
        title="Drop PDF files here or click to add"
        description="Add multiple PDFs — they will be merged in order"
        icon={<div className="text-4xl" aria-hidden="true">📄</div>}
      />

      {files.length > 0 && (
        <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider tabular-nums">
              Files ({files.length}) — drag or use arrows to reorder
            </h2>
            <button
              type="button"
              onClick={clearAll}
              disabled={progressState.isProcessing}
              className="min-h-11 px-3 rounded-xl text-xs text-error hover:bg-error/10 font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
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
              items={files.map((f) => f.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {files.map((f, i) => (
                  <SortableFileItem
                    key={f.id}
                    f={f}
                    i={i}
                    disabled={progressState.isProcessing}
                    removeFile={removeFile}
                    moveUp={moveUp}
                    moveDown={moveDown}
                    totalFiles={files.length}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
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

      <div className="flex gap-4">
        <button
          type="button"
          onClick={merge}
          disabled={files.length < 2 || progressState.isProcessing}
          className="flex-1 min-h-12 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:opacity-95 active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 flex items-center justify-center gap-1 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2"
        >
          {progressState.isProcessing
            ? "Processing..."
            : `Merge ${files.length} PDF${files.length !== 1 ? "s" : ""}`}
        </button>

        {progressState.isProcessing && (
          <button
            type="button"
            onClick={cancelMerge}
            className="min-h-12 px-6 py-4 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            Cancel
          </button>
        )}
      </div>

      {result && (
        <div
          aria-live="polite"
          className="bg-success/10 border border-success/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-success shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold text-text text-sm tabular-nums">
                Merged {result.fileCount} PDFs ({formatBytes(result.sizeBytes)})
              </p>
              <p className="text-xs text-text-3">
                Processed locally in your browser. Click below if your download did not start automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload(result.url, result.filename)}
            className="min-h-11 px-5 py-2.5 bg-success text-white font-semibold rounded-xl hover:opacity-95 inline-flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download Merged PDF</span>
          </button>
        </div>
      )}

      <WorkflowSuggestions />
    </div>
  );
}
