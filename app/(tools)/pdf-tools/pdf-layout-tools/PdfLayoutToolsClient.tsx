"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Layers,
  LayoutGrid,
  Loader2,
  type LucideIcon,
  RotateCcw,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/Progress";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { workerManager } from "@/src/workers/manager";
import { blobManager } from "@/src/lib/blob-manager";
import { cn } from "@/src/lib/utils";
import type { TaskProgress } from "@/src/workers/types";

type LayoutTabId = "flatten" | "nup" | "interleave";
type FlattenMode = "acroform" | "raster";
type NUpPerSheet = 2 | 4 | 6 | 9 | 16;
type NUpPageSize = "a4" | "letter" | "legal";
type NUpOrientation = "portrait" | "landscape";

interface JobResult {
  data: Uint8Array;
  filename: string;
  inputBytes: number;
  outputBytes: number;
  summary: string;
}

const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MB

const TABS: ReadonlyArray<{
  id: LayoutTabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}> = [
  { id: "flatten", label: "Flatten", shortLabel: "Flatten", icon: Layers },
  { id: "nup", label: "N-up Grid", shortLabel: "N-up", icon: LayoutGrid },
  { id: "interleave", label: "Interleave", shortLabel: "Interleave", icon: Shuffle },
];

const PER_SHEET_OPTIONS: ReadonlyArray<NUpPerSheet> = [2, 4, 6, 9, 16];

const PAGE_SIZE_OPTIONS: ReadonlyArray<{ value: NUpPageSize; label: string; dimensions: string }> = [
  { value: "a4", label: "A4", dimensions: "210 × 297 mm" },
  { value: "letter", label: "US Letter", dimensions: "8.5 × 11 in" },
  { value: "legal", label: "US Legal", dimensions: "8.5 × 14 in" },
];

const GRID_COLS_CLASS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
};

const GRID_ROWS_CLASS: Record<number, string> = {
  1: "grid-rows-1",
  2: "grid-rows-2",
  3: "grid-rows-3",
  4: "grid-rows-4",
};

const SHEET_ASPECT_CLASS: Record<NUpPageSize, Record<NUpOrientation, string>> = {
  a4: {
    portrait: "aspect-[595/842] max-w-[196px]",
    landscape: "aspect-[842/595] max-w-[280px]",
  },
  letter: {
    portrait: "aspect-[612/792] max-w-[205px]",
    landscape: "aspect-[792/612] max-w-[280px]",
  },
  legal: {
    portrait: "aspect-[612/1008] max-w-[172px]",
    landscape: "aspect-[1008/612] max-w-[296px]",
  },
};

function getNUpGrid(perSheet: NUpPerSheet, orientation: NUpOrientation): [number, number] {
  const gridMap: Record<NUpPerSheet, [number, number]> = {
    2: orientation === "landscape" ? [2, 1] : [1, 2],
    4: [2, 2],
    6: orientation === "landscape" ? [3, 2] : [2, 3],
    9: [3, 3],
    16: [4, 4],
  };
  return gridMap[perSheet];
}

function getPreviewPaddingClass(marginPt: number): string {
  if (marginPt === 0) return "p-0 gap-0";
  if (marginPt <= 14) return "p-1.5 gap-1";
  if (marginPt <= 28) return "p-2.5 gap-1.5";
  if (marginPt <= 44) return "p-4 gap-2";
  if (marginPt <= 60) return "p-5 gap-2";
  return "p-6 gap-2.5";
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 1 : 2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatSizeDelta(inputBytes: number, outputBytes: number): string {
  if (inputBytes <= 0) return "";
  const diff = outputBytes - inputBytes;
  const pct = Math.abs((diff / inputBytes) * 100);
  if (diff === 0) return "Same size as input";
  if (diff < 0) return `${pct.toFixed(1)}% smaller than input`;
  return `${pct.toFixed(1)}% larger than input`;
}

function stripPdfExt(name: string): string {
  const base = name.replace(/\.pdf$/i, "").trim();
  return base || "document";
}

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error) {
    return err.name === "AbortError" || /aborted|cancelled|canceled/i.test(err.message);
  }
  return false;
}

function toUserErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "An unexpected error occurred while processing the PDF.";
  if (/encrypted|password/i.test(raw)) {
    return "This PDF appears to be encrypted or password-protected. Unlock it first, then try again.";
  }
  return raw;
}

interface SelectedFileRowProps {
  label?: string | undefined;
  file: File;
  disabled: boolean;
  onRemove: () => void;
}

function SelectedFileRow({ label, file, disabled, onRemove }: SelectedFileRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg-input p-3 min-w-0">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-xl bg-primary/10 text-accent-text flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          {label && (
            <p className="text-xs font-semibold uppercase tracking-wide text-text-3 truncate">
              {label}
            </p>
          )}
          <p className="text-sm font-medium text-text truncate" title={file.name}>
            {file.name}
          </p>
          <p className="text-xs text-text-3 tabular-nums">{formatBytes(file.size)}</p>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className="px-2.5 shrink-0 text-text-3 hov:text-danger-text"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Remove</span>
      </Button>
    </div>
  );
}

interface ResultCardProps {
  result: JobResult;
  inputDetail?: string | undefined;
  onDownload: () => void;
  onClear: () => void;
}

function ResultCard({ result, inputDetail, onDownload, onClear }: ResultCardProps) {
  const deltaText = formatSizeDelta(result.inputBytes, result.outputBytes);
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-success/30 bg-success/5 p-4 sm:p-5 space-y-4 min-w-0"
    >
      <div className="flex items-start justify-between gap-3 min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm sm:text-base font-semibold text-text">Ready to download</h3>
            <p className="text-xs sm:text-sm text-text-2 break-all">{result.filename}</p>
            <p className="text-xs text-text-3">{result.summary}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClear}
          aria-label="Dismiss result"
          className="px-2.5 shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-border bg-bg-input p-3 min-w-0">
          <p className="text-text-3 font-medium">Input size</p>
          <p className="text-base font-semibold text-text tabular-nums mt-0.5">
            {formatBytes(result.inputBytes)}
          </p>
          {inputDetail && <p className="text-text-3 mt-0.5 break-words">{inputDetail}</p>}
        </div>
        <div className="rounded-xl border border-border bg-bg-input p-3 min-w-0">
          <p className="text-text-3 font-medium">Output size</p>
          <p className="text-base font-semibold text-text tabular-nums mt-0.5">
            {formatBytes(result.outputBytes)}
          </p>
          {deltaText && <p className="text-text-3 mt-0.5">{deltaText}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="md" onClick={onDownload} className="min-h-11">
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Download PDF</span>
        </Button>
        <Button variant="secondary" size="md" onClick={onClear} className="min-h-11">
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>Clear Output</span>
        </Button>
      </div>
    </div>
  );
}

export default function PdfLayoutToolsClient() {
  const [activeTab, setActiveTab] = useState<LayoutTabId>("flatten");
  const tabRefs = useRef<Record<LayoutTabId, HTMLButtonElement | null>>({
    flatten: null,
    nup: null,
    interleave: null,
  });

  // Flatten state
  const [flattenFile, setFlattenFile] = useState<File | null>(null);
  const [flattenMode, setFlattenMode] = useState<FlattenMode>("acroform");
  const [rasterScale, setRasterScale] = useState<number>(1.5);
  const [rasterQualityPct, setRasterQualityPct] = useState<number>(85);

  // N-up state
  const [nupFile, setNupFile] = useState<File | null>(null);
  const [perSheet, setPerSheet] = useState<NUpPerSheet>(4);
  const [pageSize, setPageSize] = useState<NUpPageSize>("a4");
  const [orientation, setOrientation] = useState<NUpOrientation>("landscape");
  const [marginPt, setMarginPt] = useState<number>(18);
  const [drawBorders, setDrawBorders] = useState<boolean>(true);

  // Interleave state
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [reverseB, setReverseB] = useState<boolean>(false);

  // Shared async worker state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [runningTab, setRunningTab] = useState<LayoutTabId | null>(null);
  const [progress, setProgress] = useState<TaskProgress>({ percent: 0, message: "" });
  const [errors, setErrors] = useState<Partial<Record<LayoutTabId, string>>>({});
  const [results, setResults] = useState<Partial<Record<LayoutTabId, JobResult>>>({});

  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const clearTabFeedback = useCallback((tab: LayoutTabId) => {
    setErrors((prev) => {
      if (!prev[tab]) return prev;
      const next = { ...prev };
      delete next[tab];
      return next;
    });
    setResults((prev) => {
      if (!prev[tab]) return prev;
      const next = { ...prev };
      delete next[tab];
      return next;
    });
  }, []);

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleTabKeyDown = useCallback((e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex = currentIndex;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TABS.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const nextTab = TABS[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  }, []);

  const validateAndPickPdf = useCallback((files: File[], tab: LayoutTabId): File | null => {
    const file = files[0];
    if (!file) return null;
    if (!isPdfFile(file)) {
      setErrors((prev) => ({
        ...prev,
        [tab]: `Unsupported file "${file.name}". Please choose a PDF (.pdf) file.`,
      }));
      return null;
    }
    if (file.size === 0) {
      setErrors((prev) => ({
        ...prev,
        [tab]: `"${file.name}" is empty (0 bytes).`,
      }));
      return null;
    }
    return file;
  }, []);

  const handleRunFlatten = useCallback(async () => {
    if (!flattenFile || isProcessing) return;
    clearTabFeedback("flatten");
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsProcessing(true);
    setRunningTab("flatten");
    setProgress({ percent: 5, message: "Reading PDF file..." });

    try {
      const buf = await flattenFile.arrayBuffer();
      if (controller.signal.aborted) {
        throw new DOMException("Operation cancelled.", "AbortError");
      }
      const options =
        flattenMode === "raster"
          ? { mode: "raster" as const, scale: rasterScale, jpegQuality: rasterQualityPct / 100 }
          : { mode: "acroform" as const };

      const outBytes = await workerManager.flattenPdf(
        buf,
        options,
        (p) => {
          if (isMountedRef.current) setProgress(p);
        },
        controller.signal
      );

      if (!isMountedRef.current || controller.signal.aborted) return;

      const filename = `${stripPdfExt(flattenFile.name)}-flattened.pdf`;
      const summary =
        flattenMode === "raster"
          ? `Rasterized every page at ${rasterScale.toFixed(2)}× scale and ${rasterQualityPct}% JPEG quality. Text, links, bookmarks, outlines, and form fields were removed.`
          : "AcroForm fields flattened while keeping vector text and document structure intact (if present).";

      setResults((prev) => ({
        ...prev,
        flatten: {
          data: outBytes,
          filename,
          inputBytes: flattenFile.size,
          outputBytes: outBytes.byteLength,
          summary,
        },
      }));
      setProgress({ percent: 100, message: "Done!" });
    } catch (err) {
      if (!isMountedRef.current) return;
      if (isAbortError(err)) {
        setErrors((prev) => ({ ...prev, flatten: "Flattening cancelled." }));
      } else {
        setErrors((prev) => ({ ...prev, flatten: toUserErrorMessage(err) }));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (isMountedRef.current) {
        setIsProcessing(false);
        setRunningTab(null);
      }
    }
  }, [clearTabFeedback, flattenFile, flattenMode, isProcessing, rasterQualityPct, rasterScale]);

  const handleRunNUp = useCallback(async () => {
    if (!nupFile || isProcessing) return;
    clearTabFeedback("nup");
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsProcessing(true);
    setRunningTab("nup");
    setProgress({ percent: 5, message: "Reading PDF file..." });

    try {
      const buf = await nupFile.arrayBuffer();
      if (controller.signal.aborted) {
        throw new DOMException("Operation cancelled.", "AbortError");
      }

      const outBytes = await workerManager.nUpPdf(
        buf,
        {
          perSheet,
          pageSize,
          orientation,
          marginPt,
          drawBorders,
        },
        (p) => {
          if (isMountedRef.current) setProgress(p);
        },
        controller.signal
      );

      if (!isMountedRef.current || controller.signal.aborted) return;

      const [cols, rows] = getNUpGrid(perSheet, orientation);
      const sizeMeta = PAGE_SIZE_OPTIONS.find((s) => s.value === pageSize);
      const filename = `${stripPdfExt(nupFile.name)}-${perSheet}up.pdf`;
      const summary = `${perSheet} pages per sheet (${cols} × ${rows} grid) on ${sizeMeta?.label ?? pageSize.toUpperCase()} ${orientation}, ${marginPt} pt margin${drawBorders ? " with cell borders" : ""}.`;

      setResults((prev) => ({
        ...prev,
        nup: {
          data: outBytes,
          filename,
          inputBytes: nupFile.size,
          outputBytes: outBytes.byteLength,
          summary,
        },
      }));
      setProgress({ percent: 100, message: "Done!" });
    } catch (err) {
      if (!isMountedRef.current) return;
      if (isAbortError(err)) {
        setErrors((prev) => ({ ...prev, nup: "N-up layout cancelled." }));
      } else {
        setErrors((prev) => ({ ...prev, nup: toUserErrorMessage(err) }));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (isMountedRef.current) {
        setIsProcessing(false);
        setRunningTab(null);
      }
    }
  }, [clearTabFeedback, drawBorders, isProcessing, marginPt, nupFile, orientation, pageSize, perSheet]);

  const handleRunInterleave = useCallback(async () => {
    if (!fileA || !fileB || isProcessing) return;
    clearTabFeedback("interleave");
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsProcessing(true);
    setRunningTab("interleave");
    setProgress({ percent: 5, message: "Reading both PDF files..." });

    try {
      const [bufA, bufB] = await Promise.all([fileA.arrayBuffer(), fileB.arrayBuffer()]);
      if (controller.signal.aborted) {
        throw new DOMException("Operation cancelled.", "AbortError");
      }

      const outBytes = await workerManager.interleavePdfs(
        bufA,
        bufB,
        { reverseB },
        (p) => {
          if (isMountedRef.current) setProgress(p);
        },
        controller.signal
      );

      if (!isMountedRef.current || controller.signal.aborted) return;

      const summary = reverseB
        ? "Alternated PDF A pages with reversed PDF B pages. Any unmatched trailing pages were appended in order."
        : "Alternated PDF A and PDF B pages in forward order. Any unmatched trailing pages were appended in order.";

      setResults((prev) => ({
        ...prev,
        interleave: {
          data: outBytes,
          filename: "interleaved.pdf",
          inputBytes: fileA.size + fileB.size,
          outputBytes: outBytes.byteLength,
          summary,
        },
      }));
      setProgress({ percent: 100, message: "Done!" });
    } catch (err) {
      if (!isMountedRef.current) return;
      if (isAbortError(err)) {
        setErrors((prev) => ({ ...prev, interleave: "Interleaving cancelled." }));
      } else {
        setErrors((prev) => ({ ...prev, interleave: toUserErrorMessage(err) }));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (isMountedRef.current) {
        setIsProcessing(false);
        setRunningTab(null);
      }
    }
  }, [clearTabFeedback, fileA, fileB, isProcessing, reverseB]);

  const handleDownloadResult = useCallback((result: JobResult) => {
    const blob = new Blob([new Uint8Array(result.data)], { type: "application/pdf" });
    blobManager.download(blob, result.filename);
  }, []);

  const flattenResult = results.flatten;
  const nupResult = results.nup;
  const interleaveResult = results.interleave;

  const [previewCols, previewRows] = getNUpGrid(perSheet, orientation);
  const previewGutterPt = Math.min(12, marginPt / 2);
  const activePageSizeMeta = PAGE_SIZE_OPTIONS.find((s) => s.value === pageSize);
  const runningLabel =
    runningTab === "flatten"
      ? "Flattening PDF"
      : runningTab === "nup"
        ? "Building N-up PDF"
        : runningTab === "interleave"
          ? "Interleaving PDFs"
          : "Processing PDF";

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PrivacyBadge message="Zero uploads — processed locally in your browser" />
        <p className="text-xs text-text-3">Max 100 MB per PDF</p>
      </div>

      {/* Accessible 3-tab bar */}
      <div
        role="tablist"
        aria-label="PDF layout tools"
        className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border bg-surface-elevated p-1.5 min-w-0"
      >
        {TABS.map((tab, index) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`pdf-layout-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`pdf-layout-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={cn(
                "min-h-11 min-w-0 inline-flex flex-col min-[380px]:flex-row items-center justify-center gap-0.5 min-[380px]:gap-1.5 sm:gap-2 rounded-xl py-1.5 px-1.5 sm:px-4 text-xs sm:text-sm font-medium transition-colors cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
                isSelected
                  ? "bg-surface text-text border border-border shadow-sm font-semibold"
                  : "text-text-2 border border-transparent hov:text-text hov:bg-surface/60"
              )}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap sm:hidden">{tab.shortLabel}</span>
              <span className="truncate hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Shared Live Progress Bar */}
      {isProcessing && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-surface p-3.5 sm:p-5 space-y-3 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Loader2 className="w-4 h-4 text-accent-text animate-spin shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text">{runningLabel}</p>
                <p className="text-xs text-text-3 truncate">
                  {progress.message || "Working in background worker..."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-sm font-semibold text-text tabular-nums">
                {Math.min(100, Math.max(0, Math.round(progress.percent)))}%
              </span>
              <Button variant="danger" size="sm" onClick={handleCancel} className="min-h-11">
                Cancel
              </Button>
            </div>
          </div>
          <ProgressBar progress={progress.percent} />
        </div>
      )}

      {/* Tab 1: Flatten */}
      <div
        id="pdf-layout-panel-flatten"
        role="tabpanel"
        aria-labelledby="pdf-layout-tab-flatten"
        tabIndex={0}
        hidden={activeTab !== "flatten"}
        className="space-y-5 min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-2xl"
      >
        <div className="rounded-2xl sm:rounded-3xl border border-border bg-surface p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full overflow-hidden">
          {!flattenFile ? (
            <DropZone
              accept="application/pdf,.pdf"
              multiple={false}
              maxSize={MAX_PDF_BYTES}
              title="Drop PDF to flatten"
              description="Click or drag a single PDF file (up to 100 MB)"
              onFilesSelected={(files) => {
                const picked = validateAndPickPdf(files, "flatten");
                if (picked) {
                  clearTabFeedback("flatten");
                  setFlattenFile(picked);
                }
              }}
            />
          ) : (
            <SelectedFileRow
              file={flattenFile}
              disabled={isProcessing}
              onRemove={() => {
                setFlattenFile(null);
                clearTabFeedback("flatten");
              }}
            />
          )}

          <fieldset className="space-y-3 min-w-0">
            <legend className="text-sm font-semibold text-text">Flatten mode</legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 min-w-0">
              <label
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 cursor-pointer min-h-11 transition-colors min-w-0",
                  "focus-within:ring-2 focus-within:ring-border-focus focus-within:ring-offset-2 focus-within:ring-offset-bg",
                  flattenMode === "acroform"
                    ? "border-primary bg-primary/5"
                    : "border-border bg-bg-input hov:border-border-strong"
                )}
              >
                <input
                  type="radio"
                  name="flatten-mode"
                  value="acroform"
                  checked={flattenMode === "acroform"}
                  disabled={isProcessing}
                  onChange={() => {
                    setFlattenMode("acroform");
                    clearTabFeedback("flatten");
                  }}
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-text">Flatten Form Fields (AcroForm)</p>
                  <p className="text-xs text-text-2 leading-relaxed">
                    Merges fillable AcroForm inputs into page graphics while preserving vector text,
                    links, and bookmarks. If the PDF has no AcroForm, it saves cleanly. Dynamic XFA
                    forms are not supported.
                  </p>
                </div>
              </label>

              <label
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 cursor-pointer min-h-11 transition-colors min-w-0",
                  "focus-within:ring-2 focus-within:ring-border-focus focus-within:ring-offset-2 focus-within:ring-offset-bg",
                  flattenMode === "raster"
                    ? "border-primary bg-primary/5"
                    : "border-border bg-bg-input hov:border-border-strong"
                )}
              >
                <input
                  type="radio"
                  name="flatten-mode"
                  value="raster"
                  checked={flattenMode === "raster"}
                  disabled={isProcessing}
                  onChange={() => {
                    setFlattenMode("raster");
                    clearTabFeedback("flatten");
                  }}
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-text">Raster Flatten (Full Page Images)</p>
                  <p className="text-xs text-text-2 leading-relaxed">
                    Renders every page to an opaque JPEG image on a white background and strips
                    metadata, outlines, names, open actions, and interactive fields.
                  </p>
                </div>
              </label>
            </div>
          </fieldset>

          {flattenMode === "raster" && (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-sm text-warning-text"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold">Raster mode permanently removes vector and interactive content</p>
                  <p className="text-xs sm:text-sm leading-relaxed">
                    Each page is rendered to a flat JPEG image. Selectable/searchable text, links,
                    bookmarks, outlines, and form fields are removed, and output file size may grow
                    at higher render scales. Requires browser worker <code>OffscreenCanvas</code> support.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-border bg-bg-input p-3.5 sm:p-4 min-w-0">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="raster-scale-slider" className="text-sm font-medium text-text">
                      Render scale
                    </label>
                    <span className="text-xs font-mono font-semibold text-accent-text tabular-nums">
                      {rasterScale.toFixed(2)}× (≈{Math.round(rasterScale * 72)} DPI)
                    </span>
                  </div>
                  <input
                    id="raster-scale-slider"
                    type="range"
                    min={0.75}
                    max={3}
                    step={0.25}
                    value={rasterScale}
                    disabled={isProcessing}
                    onChange={(e) => {
                      setRasterScale(Number(e.target.value));
                      clearTabFeedback("flatten");
                    }}
                    className="w-full min-h-11 accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                  />
                  <div className="flex justify-between text-xs text-text-3 tabular-nums">
                    <span>0.75× (small)</span>
                    <span>1.5× (default)</span>
                    <span>3.0× (crisp)</span>
                  </div>
                </div>

                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="raster-quality-slider" className="text-sm font-medium text-text">
                      JPEG quality
                    </label>
                    <span className="text-xs font-mono font-semibold text-accent-text tabular-nums">
                      {rasterQualityPct}%
                    </span>
                  </div>
                  <input
                    id="raster-quality-slider"
                    type="range"
                    min={40}
                    max={95}
                    step={1}
                    value={rasterQualityPct}
                    disabled={isProcessing}
                    onChange={(e) => {
                      setRasterQualityPct(Number(e.target.value));
                      clearTabFeedback("flatten");
                    }}
                    className="w-full min-h-11 accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                  />
                  <div className="flex justify-between text-xs text-text-3 tabular-nums">
                    <span>40% (smaller)</span>
                    <span>85% (default)</span>
                    <span>95% (max)</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {errors.flatten && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-sm text-danger-text"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="min-w-0 break-words">{errors.flatten}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="md"
              disabled={!flattenFile || isProcessing}
              loading={isProcessing && runningTab === "flatten"}
              onClick={handleRunFlatten}
              className="min-h-11"
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>Flatten PDF</span>
            </Button>
            {isProcessing && runningTab === "flatten" && (
              <Button variant="danger" size="md" onClick={handleCancel} className="min-h-11">
                Cancel
              </Button>
            )}
          </div>
        </div>

        {flattenResult && (
          <ResultCard
            result={flattenResult}
            onDownload={() => handleDownloadResult(flattenResult)}
            onClear={() => clearTabFeedback("flatten")}
          />
        )}
      </div>

      {/* Tab 2: N-up Grid */}
      <div
        id="pdf-layout-panel-nup"
        role="tabpanel"
        aria-labelledby="pdf-layout-tab-nup"
        tabIndex={0}
        hidden={activeTab !== "nup"}
        className="space-y-5 min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-2xl"
      >
        <div className="rounded-2xl sm:rounded-3xl border border-border bg-surface p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full overflow-hidden">
          {!nupFile ? (
            <DropZone
              accept="application/pdf,.pdf"
              multiple={false}
              maxSize={MAX_PDF_BYTES}
              title="Drop PDF for N-up layout"
              description="Click or drag a single PDF file (up to 100 MB)"
              onFilesSelected={(files) => {
                const picked = validateAndPickPdf(files, "nup");
                if (picked) {
                  clearTabFeedback("nup");
                  setNupFile(picked);
                }
              }}
            />
          ) : (
            <SelectedFileRow
              file={nupFile}
              disabled={isProcessing}
              onRemove={() => {
                setNupFile(null);
                clearTabFeedback("nup");
              }}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
            <div className="lg:col-span-7 space-y-5 min-w-0">
              <fieldset className="space-y-2.5 min-w-0">
                <legend className="text-sm font-semibold text-text">Pages per sheet</legend>
                <div className="flex flex-wrap gap-2">
                  {PER_SHEET_OPTIONS.map((count) => {
                    const selected = perSheet === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={selected}
                        disabled={isProcessing}
                        onClick={() => {
                          setPerSheet(count);
                          clearTabFeedback("nup");
                        }}
                        className={cn(
                          "min-h-11 min-w-12 px-4 rounded-xl border text-sm font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-50",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
                          selected
                            ? "border-primary bg-primary text-white"
                            : "border-border bg-bg-input text-text-2 hov:border-border-strong hov:text-text"
                        )}
                      >
                        {count}-up
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                <div className="space-y-1.5 min-w-0">
                  <label htmlFor="nup-page-size" className="block text-sm font-semibold text-text">
                    Output sheet size
                  </label>
                  <select
                    id="nup-page-size"
                    value={pageSize}
                    disabled={isProcessing}
                    onChange={(e) => {
                      setPageSize(e.target.value as NUpPageSize);
                      clearTabFeedback("nup");
                    }}
                    className="w-full min-h-11 rounded-input border border-border-strong bg-bg-input px-3 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {PAGE_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} ({opt.dimensions})
                      </option>
                    ))}
                  </select>
                </div>

                <fieldset className="space-y-1.5 min-w-0">
                  <legend className="block text-sm font-semibold text-text">Orientation</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(["portrait", "landscape"] as const).map((dir) => {
                      const selected = orientation === dir;
                      return (
                        <button
                          key={dir}
                          type="button"
                          aria-pressed={selected}
                          disabled={isProcessing}
                          onClick={() => {
                            setOrientation(dir);
                            clearTabFeedback("nup");
                          }}
                          className={cn(
                            "min-h-11 px-3 rounded-xl border text-sm font-medium capitalize transition-colors cursor-pointer disabled:opacity-50",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
                            selected
                              ? "border-primary bg-primary/10 text-accent-text font-semibold"
                              : "border-border bg-bg-input text-text-2 hov:border-border-strong hov:text-text"
                          )}
                        >
                          {dir}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <div className="space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="nup-margin-slider" className="text-sm font-semibold text-text">
                    Page margin
                  </label>
                  <span className="text-xs font-mono font-semibold text-accent-text tabular-nums">
                    {marginPt} pt (gutter {previewGutterPt} pt)
                  </span>
                </div>
                <input
                  id="nup-margin-slider"
                  type="range"
                  min={0}
                  max={72}
                  step={2}
                  value={marginPt}
                  disabled={isProcessing}
                  onChange={(e) => {
                    setMarginPt(Number(e.target.value));
                    clearTabFeedback("nup");
                  }}
                  className="w-full min-h-11 accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                />
                <div className="flex justify-between text-xs text-text-3 tabular-nums">
                  <span>0 pt (bleed)</span>
                  <span>18 pt (0.25 in)</span>
                  <span>72 pt (1 in)</span>
                </div>
              </div>

              <label className="flex items-center gap-3 rounded-xl border border-border bg-bg-input px-3.5 py-2.5 min-h-11 cursor-pointer focus-within:ring-2 focus-within:ring-border-focus">
                <input
                  type="checkbox"
                  checked={drawBorders}
                  disabled={isProcessing}
                  onChange={(e) => {
                    setDrawBorders(e.target.checked);
                    clearTabFeedback("nup");
                  }}
                  className="h-4 w-4 shrink-0 accent-primary"
                />
                <span className="text-sm text-text font-medium">
                  Draw cell borders (0.5 pt subtle hairline around each page slot)
                </span>
              </label>
            </div>

            {/* Live CSS Grid Layout Preview */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-border bg-bg-input p-4 sm:p-5 space-y-3 min-w-0">
              <div className="text-center space-y-0.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-3">
                  Sheet Preview
                </p>
                <p className="text-sm font-semibold text-text tabular-nums">
                  {activePageSizeMeta?.label} {orientation} · {previewCols} × {previewRows} grid
                </p>
              </div>

              <div
                aria-label={`Grid preview showing ${perSheet} pages arranged in ${previewCols} columns by ${previewRows} rows on ${activePageSizeMeta?.label} ${orientation} sheet`}
                className={cn(
                  "w-full mx-auto rounded-md border border-border-strong bg-bg shadow-sm grid overflow-hidden transition-all duration-200",
                  SHEET_ASPECT_CLASS[pageSize][orientation],
                  GRID_COLS_CLASS[previewCols],
                  GRID_ROWS_CLASS[previewRows],
                  getPreviewPaddingClass(marginPt)
                )}
              >
                {Array.from({ length: perSheet }, (_, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex items-center justify-center rounded-[2px] bg-primary/10 text-accent-text font-mono font-semibold tabular-nums min-w-0 min-h-0",
                      perSheet === 16 ? "text-[10px]" : "text-xs",
                      drawBorders ? "border border-border-strong/70" : "border border-dashed border-primary/25"
                    )}
                  >
                    {i + 1}
                  </div>
                ))}
              </div>

              <p className="text-xs text-text-3 text-center leading-relaxed">
                Source pages fill row-major (left-to-right, top-to-bottom), scaled proportionally to
                fit inside each cell without cropping.
              </p>
            </div>
          </div>

          {errors.nup && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-sm text-danger-text"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="min-w-0 break-words">{errors.nup}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="md"
              disabled={!nupFile || isProcessing}
              loading={isProcessing && runningTab === "nup"}
              onClick={handleRunNUp}
              className="min-h-11"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              <span>Create {perSheet}-up PDF</span>
            </Button>
            {isProcessing && runningTab === "nup" && (
              <Button variant="danger" size="md" onClick={handleCancel} className="min-h-11">
                Cancel
              </Button>
            )}
          </div>
        </div>

        {nupResult && (
          <ResultCard
            result={nupResult}
            onDownload={() => handleDownloadResult(nupResult)}
            onClear={() => clearTabFeedback("nup")}
          />
        )}
      </div>

      {/* Tab 3: Interleave */}
      <div
        id="pdf-layout-panel-interleave"
        role="tabpanel"
        aria-labelledby="pdf-layout-tab-interleave"
        tabIndex={0}
        hidden={activeTab !== "interleave"}
        className="space-y-5 min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-2xl"
      >
        <div className="rounded-2xl sm:rounded-3xl border border-border bg-surface p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
            <div className="space-y-2 min-w-0">
              <h3 className="text-sm font-semibold text-text">PDF A — Odd / Front Pages</h3>
              {!fileA ? (
                <DropZone
                  accept="application/pdf,.pdf"
                  multiple={false}
                  maxSize={MAX_PDF_BYTES}
                  title="Drop PDF A (Odd / Front)"
                  description="Pages 1, 3, 5… (max 100 MB)"
                  onFilesSelected={(files) => {
                    const picked = validateAndPickPdf(files, "interleave");
                    if (picked) {
                      clearTabFeedback("interleave");
                      setFileA(picked);
                    }
                  }}
                />
              ) : (
                <SelectedFileRow
                  label="PDF A — Odd / Front"
                  file={fileA}
                  disabled={isProcessing}
                  onRemove={() => {
                    setFileA(null);
                    clearTabFeedback("interleave");
                  }}
                />
              )}
            </div>

            <div className="space-y-2 min-w-0">
              <h3 className="text-sm font-semibold text-text">PDF B — Even / Back Pages</h3>
              {!fileB ? (
                <DropZone
                  accept="application/pdf,.pdf"
                  multiple={false}
                  maxSize={MAX_PDF_BYTES}
                  title="Drop PDF B (Even / Back)"
                  description={reverseB ? "Scanned in reverse order (max 100 MB)" : "Pages 2, 4, 6… (max 100 MB)"}
                  onFilesSelected={(files) => {
                    const picked = validateAndPickPdf(files, "interleave");
                    if (picked) {
                      clearTabFeedback("interleave");
                      setFileB(picked);
                    }
                  }}
                />
              ) : (
                <SelectedFileRow
                  label="PDF B — Even / Back"
                  file={fileB}
                  disabled={isProcessing}
                  onRemove={() => {
                    setFileB(null);
                    clearTabFeedback("interleave");
                  }}
                />
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-bg-input p-3.5 sm:p-4 min-w-0">
            <label className="flex items-start gap-3 min-h-11 cursor-pointer min-w-0 flex-1 focus-within:ring-2 focus-within:ring-border-focus rounded-lg">
              <input
                type="checkbox"
                checked={reverseB}
                disabled={isProcessing}
                onChange={(e) => {
                  setReverseB(e.target.checked);
                  clearTabFeedback("interleave");
                }}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              <div className="space-y-0.5 min-w-0">
                <span className="block text-sm font-semibold text-text">
                  Reverse PDF B page order — for single-sided duplex scans
                </span>
                <span className="block text-xs text-text-3 leading-relaxed">
                  Enable this if you flipped the paper stack over after scanning the front sides, so
                  the back sides were captured last-to-first.
                </span>
              </div>
            </label>

            {(fileA || fileB) && (
              <Button
                variant="secondary"
                size="sm"
                disabled={isProcessing}
                onClick={() => {
                  const prevA = fileA;
                  const prevB = fileB;
                  setFileA(prevB);
                  setFileB(prevA);
                  clearTabFeedback("interleave");
                }}
                className="min-h-11 shrink-0"
              >
                <ArrowRightLeft className="w-4 h-4" aria-hidden="true" />
                <span>Swap A / B</span>
              </Button>
            )}
          </div>

          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-elevated p-3.5 text-xs sm:text-sm text-text-2"
          >
            <Info className="w-4 h-4 text-accent-text shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed min-w-0">
              Output order alternates{" "}
              <span className="font-mono text-text">
                {reverseB ? "A1, B(last), A2, B(last-1), …" : "A1, B1, A2, B2, …"}
              </span>
              . If one PDF has more pages than the other, the unmatched trailing pages from the
              longer PDF are appended in order at the end.
            </p>
          </div>

          {errors.interleave && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-sm text-danger-text"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="min-w-0 break-words">{errors.interleave}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="md"
              disabled={!fileA || !fileB || isProcessing}
              loading={isProcessing && runningTab === "interleave"}
              onClick={handleRunInterleave}
              className="min-h-11"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>Interleave PDFs</span>
            </Button>
            {isProcessing && runningTab === "interleave" && (
              <Button variant="danger" size="md" onClick={handleCancel} className="min-h-11">
                Cancel
              </Button>
            )}
          </div>
        </div>

        {interleaveResult && (
          <ResultCard
            result={interleaveResult}
            inputDetail={
              fileA && fileB
                ? `PDF A (${formatBytes(fileA.size)}) + PDF B (${formatBytes(fileB.size)})`
                : undefined
            }
            onDownload={() => handleDownloadResult(interleaveResult)}
            onClear={() => clearTabFeedback("interleave")}
          />
        )}
      </div>
    </div>
  );
}
