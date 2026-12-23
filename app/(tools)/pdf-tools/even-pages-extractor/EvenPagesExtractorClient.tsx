"use client";

import React, { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { PdfPagePreview } from "@/components/ui/PdfPagePreview";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { formatError } from "@/src/lib/formatError";
import { useProgress } from "@/src/contexts/ProgressContext";
import { useToast } from "@/components/ui/Toast";
import { Check, File, Download, AlertCircle, RotateCcw } from "lucide-react";
import { cn } from "@/src/lib/utils";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

export default function EvenPagesExtractorClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();
  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();

  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [selectedEvenPages, setSelectedEvenPages] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [resultUrl, setResultUrl] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const allEvenPages = useMemo(() => {
    const evens: number[] = [];
    for (let p = 2; p <= totalPages; p += 2) {
      evens.push(p);
    }
    return evens;
  }, [totalPages]);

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
      setTotalPages(0);
      setSelectedEvenPages([]);

      try {
        const buffer = await f.arrayBuffer();
        setFileBuffer(buffer);
        const count = await workerManager.getPdfPageCount(buffer.slice(0));
        setTotalPages(count);

        const evens: number[] = [];
        for (let p = 2; p <= count; p += 2) {
          evens.push(p);
        }
        setSelectedEvenPages(evens);
        if (evens.length === 0) {
          setError("This PDF only has 1 page, so there are no even-numbered pages to extract.");
        }
      } catch (e: unknown) {
        setError(formatError(e) || "Failed to read PDF file.");
      }
    },
    [clearResult, toast]
  );

  const togglePage = useCallback(
    (pageNumber: number) => {
      clearResult();
      setSelectedEvenPages((prev) =>
        prev.includes(pageNumber)
          ? prev.filter((p) => p !== pageNumber)
          : [...prev, pageNumber].sort((a, b) => a - b)
      );
    },
    [clearResult]
  );

  const selectAllEven = useCallback(() => {
    clearResult();
    setSelectedEvenPages(allEvenPages);
  }, [allEvenPages, clearResult]);

  const resetFile = useCallback(() => {
    abortControllerRef.current?.abort();
    clearResult();
    setFile(null);
    setFileBuffer(null);
    setTotalPages(0);
    setSelectedEvenPages([]);
    setError("");
  }, [clearResult]);

  const exportEvenPages = useCallback(async () => {
    if (!fileBuffer || !file || selectedEvenPages.length === 0) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearResult();
    setError("");
    startProcessing("heavy", () => controller.abort());
    setStage("Extracting even pages...");
    setProgress(0);

    try {
      const pagesState = selectedEvenPages.map((pageNum) => ({
        originalIndex: pageNum,
        rotation: 0,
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
      a.download = `${file.name.replace(/\.pdf$/i, "")}-even-pages.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      toast(
        `Extracted ${selectedEvenPages.length} even ${selectedEvenPages.length === 1 ? "page" : "pages"}`,
        "success"
      );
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
  }, [clearResult, createUrl, file, fileBuffer, finishProcessing, selectedEvenPages, setProgress, setStage, startProcessing, toast]);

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
              title="Extract Even Pages"
              description="Upload a PDF to automatically isolate and export even-numbered pages (2, 4, 6...)."
              icon={
                <div className="text-4xl" aria-hidden="true">
                  🔢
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
                      {totalPages} total {totalPages === 1 ? "page" : "pages"} · {selectedEvenPages.length} even {selectedEvenPages.length === 1 ? "page" : "pages"} selected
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

              {/* Even pages grid */}
              {allEvenPages.length > 0 && (
                <div className="bg-surface border border-border p-5 sm:p-6 rounded-3xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-black text-lg tracking-tight text-text">
                        Even-Numbered Pages
                      </h3>
                      <p className="text-xs font-medium text-text-4 mt-0.5 tabular-nums">
                        Pre-selected pages: {selectedEvenPages.length > 0 ? selectedEvenPages.join(", ") : "None"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={selectAllEven}
                      disabled={progressState.isProcessing || selectedEvenPages.length === allEvenPages.length}
                      className="min-h-11 px-4 py-2 rounded-xl bg-bg border border-border text-text-3 hover:text-text hover:bg-elevated text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Select All Even</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 max-h-[60vh] overflow-y-auto p-1">
                    {allEvenPages.map((pageNum) => {
                      const isSelected = selectedEvenPages.includes(pageNum);
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={`Page ${pageNum}, ${isSelected ? "selected" : "excluded"}`}
                          onClick={() => togglePage(pageNum)}
                          disabled={progressState.isProcessing}
                          className={cn(
                            "rounded-2xl border-2 p-2.5 flex flex-col gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                            isSelected
                              ? "border-blue bg-blue/5"
                              : "border-border bg-elevated opacity-60 hover:opacity-90"
                          )}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface text-text-2 border border-border tabular-nums">
                              Page {pageNum}
                            </span>
                            <span
                              aria-hidden="true"
                              className={cn(
                                "w-5 h-5 rounded-full flex items-center justify-center border",
                                isSelected
                                  ? "bg-blue border-blue text-white"
                                  : "bg-surface border-border text-transparent"
                              )}
                            >
                              <Check className="w-3 h-3" />
                            </span>
                          </div>
                          <div className="w-full flex items-center justify-center bg-surface rounded-xl p-2 overflow-hidden min-h-[150px]">
                            <PdfPagePreview file={file} pageIndex={pageNum} width={130} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
                    Extracted {selectedEvenPages.length} even {selectedEvenPages.length === 1 ? "page" : "pages"}
                  </span>
                  <a
                    href={resultUrl}
                    download={`${file.name.replace(/\.pdf$/i, "")}-even-pages.pdf`}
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
                    onClick={exportEvenPages}
                    disabled={selectedEvenPages.length === 0}
                    className="min-h-12 flex-1 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:bg-blue-dark transition-colors disabled:opacity-40 shadow-lg shadow-blue/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Extract {selectedEvenPages.length} Even {selectedEvenPages.length === 1 ? "Page" : "Pages"}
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
