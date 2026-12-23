"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { PdfPagePreview } from "@/components/ui/PdfPagePreview";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { formatError } from "@/src/lib/formatError";
import { useProgress } from "@/src/contexts/ProgressContext";
import { useToast } from "@/components/ui/Toast";
import { CopyPlus, File, RotateCw, Trash2, RotateCcw, Download, AlertCircle } from "lucide-react";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

interface PageEntry {
  id: string;
  originalIndex: number;
  rotation: number;
}

export default function DuplicatePagesClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();
  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();

  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [originalPageCount, setOriginalPageCount] = useState(0);
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [error, setError] = useState("");
  const [resultUrl, setResultUrl] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const clearResult = useCallback(() => {
    setResultUrl((prev) => {
      if (prev) revokeUrl(prev);
      return null;
    });
  }, [revokeUrl]);

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const f = files[0];
      if (!f) return;

      if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
        toast(`Invalid file type: ${f.name}. Only PDFs are allowed.`, "error");
        return;
      }
      if (f.size > MAX_FILE_SIZE) {
        toast(`File too large: ${f.name}. Maximum size is 100MB.`, "error");
        return;
      }

      clearResult();
      setFile(f);
      setError("");
      setPages([]);
      setOriginalPageCount(0);

      try {
        const buffer = await f.arrayBuffer();
        setFileBuffer(buffer);
        const count = await workerManager.getPdfPageCount(buffer.slice(0));
        setOriginalPageCount(count);
        setPages(
          Array.from({ length: count }, (_, i) => ({
            id: `orig-${i + 1}-${++seqRef.current}`,
            originalIndex: i + 1,
            rotation: 0,
          }))
        );
      } catch (e: unknown) {
        setError(formatError(e) || "Failed to read PDF file.");
      }
    },
    [clearResult, toast]
  );

  const duplicateAt = useCallback(
    (index: number) => {
      clearResult();
      setPages((prev) => {
        const target = prev[index];
        if (!target) return prev;
        const copy: PageEntry = {
          id: `copy-${target.originalIndex}-${++seqRef.current}`,
          originalIndex: target.originalIndex,
          rotation: target.rotation,
        };
        const next = [...prev];
        next.splice(index + 1, 0, copy);
        return next;
      });
    },
    [clearResult]
  );

  const duplicateAll = useCallback(() => {
    clearResult();
    setPages((prev) => [
      ...prev,
      ...prev.map((p) => ({
        id: `copy-all-${p.originalIndex}-${++seqRef.current}`,
        originalIndex: p.originalIndex,
        rotation: p.rotation,
      })),
    ]);
  }, [clearResult]);

  const resetPages = useCallback(() => {
    clearResult();
    setPages(
      Array.from({ length: originalPageCount }, (_, i) => ({
        id: `reset-${i + 1}-${++seqRef.current}`,
        originalIndex: i + 1,
        rotation: 0,
      }))
    );
  }, [clearResult, originalPageCount]);

  const rotatePage = useCallback(
    (id: string) => {
      clearResult();
      setPages((prev) =>
        prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
      );
    },
    [clearResult]
  );

  const removePage = useCallback(
    (id: string) => {
      clearResult();
      setPages((prev) => {
        if (prev.length <= 1) {
          toast("At least one page must remain in the PDF.", "info");
          return prev;
        }
        return prev.filter((p) => p.id !== id);
      });
    },
    [clearResult, toast]
  );

  const resetFile = useCallback(() => {
    abortControllerRef.current?.abort();
    clearResult();
    setFile(null);
    setFileBuffer(null);
    setOriginalPageCount(0);
    setPages([]);
    setError("");
  }, [clearResult]);

  const exportPdf = useCallback(async () => {
    if (!fileBuffer || !file || pages.length === 0) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearResult();
    setError("");
    startProcessing("heavy", () => controller.abort());
    setStage("Duplicating PDF pages...");
    setProgress(0);

    try {
      const pagesState = pages.map((p) => ({
        originalIndex: p.originalIndex,
        rotation: p.rotation,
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

      if (controller.signal.aborted) {
        throw new Error("Task cancelled");
      }

      const blob = new Blob([new Uint8Array(outBytes)], { type: "application/pdf" });
      const url = createUrl(blob);
      setResultUrl(url);

      const a = document.createElement("a");
      a.href = url;
      a.download = `${file.name.replace(/\.pdf$/i, "")}-duplicated.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      toast(`Exported ${pages.length}-page PDF locally`, "success");
      finishProcessing(true);
    } catch (e: unknown) {
      const isCancelled = e instanceof Error && (e.message === "Task cancelled" || e.name === "AbortError");
      if (isCancelled) {
        setError("Operation cancelled.");
        finishProcessing(false, new Error("Cancelled"));
      } else {
        const msg = formatError(e);
        setError(msg);
        finishProcessing(false, e instanceof Error ? e : new Error(msg));
      }
    } finally {
      abortControllerRef.current = null;
    }
  }, [clearResult, createUrl, file, fileBuffer, finishProcessing, pages, setProgress, setStage, startProcessing, toast]);

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      <ToolWorkspace
        layout="stacked"
        input={
          !file ? (
            <DropZone
              onFilesSelected={handleFiles}
              accept=".pdf,application/pdf"
              multiple={false}
              title="Duplicate PDF Pages"
              description="Upload a PDF to clone specific pages or duplicate the full document offline."
              icon={
                <div className="text-4xl" aria-hidden="true">
                  📑
                </div>
              }
            />
          ) : (
            <div className="space-y-6">
              {/* File header */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-border p-4 rounded-2xl">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-blue/10 text-blue flex items-center justify-center rounded-xl shrink-0">
                    <File className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-text truncate max-w-[220px] md:max-w-md">
                      {file.name}
                    </p>
                    <p className="text-xs text-text-4 font-bold tracking-wider uppercase tabular-nums" aria-live="polite">
                      {originalPageCount} original {originalPageCount === 1 ? "page" : "pages"} → {pages.length} output {pages.length === 1 ? "page" : "pages"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetFile}
                  disabled={progressState.isProcessing}
                  className="min-h-11 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider text-text-4 hover:text-error hover:bg-error/10 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Change File
                </button>
              </div>

              {/* Bulk actions + grid */}
              <div className="bg-surface border border-border p-5 sm:p-6 rounded-3xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-black text-lg tracking-tight text-text">
                      Page Sequence
                    </h3>
                    <p className="text-xs font-medium text-text-4 mt-0.5">
                      Click Duplicate on any page to insert a copy right after it.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={duplicateAll}
                      disabled={progressState.isProcessing || pages.length === 0}
                      className="min-h-11 px-4 py-2 rounded-xl bg-blue/10 text-blue hover:bg-blue/20 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <CopyPlus className="w-4 h-4" aria-hidden="true" />
                      <span>Duplicate All</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetPages}
                      disabled={progressState.isProcessing || pages.length === 0}
                      className="min-h-11 px-4 py-2 rounded-xl bg-bg border border-border text-text-3 hover:text-text hover:bg-elevated text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 max-h-[60vh] overflow-y-auto p-1">
                  {pages.map((page, idx) => (
                    <div
                      key={page.id}
                      className="relative rounded-2xl border border-border bg-elevated p-2.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface text-text-3 border border-border tabular-nums">
                          #{idx + 1} (P.{page.originalIndex})
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => rotatePage(page.id)}
                            disabled={progressState.isProcessing}
                            aria-label={`Rotate output page ${idx + 1} (source page ${page.originalIndex}) 90 degrees clockwise`}
                            className="min-w-11 min-h-11 flex items-center justify-center rounded-xl text-text-3 hover:text-blue hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                          >
                            <RotateCw className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePage(page.id)}
                            disabled={progressState.isProcessing || pages.length <= 1}
                            aria-label={`Remove output page ${idx + 1} (source page ${page.originalIndex})`}
                            className="min-w-11 min-h-11 flex items-center justify-center rounded-xl text-text-3 hover:text-error hover:bg-error/10 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 flex items-center justify-center bg-surface rounded-xl p-2 overflow-hidden min-h-[150px]">
                        <PdfPagePreview
                          file={file}
                          pageIndex={page.originalIndex}
                          width={130}
                          rotation={page.rotation}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => duplicateAt(idx)}
                        disabled={progressState.isProcessing}
                        className="min-h-11 w-full px-3 py-2 rounded-xl bg-blue text-white text-xs font-bold hover:bg-blue-dark transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Duplicate</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-4 bg-error/10 border border-error/25 rounded-2xl text-error text-xs font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {resultUrl && (
                <div
                  aria-live="polite"
                  className="p-4 bg-success/10 border border-success/30 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-success"
                >
                  <span className="text-sm font-bold tabular-nums">
                    Duplicated PDF ready ({pages.length} {pages.length === 1 ? "page" : "pages"})
                  </span>
                  <a
                    href={resultUrl}
                    download={`${file.name.replace(/\.pdf$/i, "")}-duplicated.pdf`}
                    className="min-h-11 px-4 py-2 rounded-xl bg-success text-white text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download Again</span>
                  </a>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                {!progressState.isProcessing ? (
                  <button
                    type="button"
                    onClick={exportPdf}
                    disabled={pages.length === 0}
                    className="min-h-12 flex-1 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:bg-blue-dark transition-colors disabled:opacity-40 shadow-lg shadow-blue/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Export Duplicated PDF ({pages.length} {pages.length === 1 ? "page" : "pages"})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => abortControllerRef.current?.abort()}
                    className="min-h-12 flex-1 py-4 px-6 bg-error/10 text-error border border-error/25 font-bold rounded-xl hover:bg-error/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Cancel Processing
                  </button>
                )}
              </div>
            </div>
          )
        }
      />
    </div>
  );
}
