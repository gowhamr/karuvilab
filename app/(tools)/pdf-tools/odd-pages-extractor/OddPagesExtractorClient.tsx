"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { File, CheckCircle2, Download, X } from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { StatusBadge, StatusType } from "@/components/system/StatusBadge";
import { ProgressBar } from "@/components/ui/Progress";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useWorkflowInput } from "@/src/lib/hooks/useWorkflowInput";
import { useWorkflowStore } from "@/src/store/useWorkflowStore";
import { useToast } from "@/components/ui/Toast";
import { workerManager } from "@/src/workers/manager";
import { formatError } from "@/src/lib/formatError";

interface ExtractResult {
  url: string;
  filename: string;
  extractedPages: number;
  totalPages: number;
  sizeBytes: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function OddPagesExtractorClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [status, setStatus] = useState<StatusType>("idle");
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ExtractResult | null>(null);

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

  const oddPageNumbers = useMemo(
    () => Array.from({ length: Math.ceil(pageCount / 2) }, (_, i) => i * 2 + 1),
    [pageCount]
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const f = files instanceof FileList ? files[0] : files[0];
      if (!f) return;

      if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
        toast(`Invalid file type: ${f.name}. Only PDFs are allowed.`, "error");
        return;
      }
      if (f.size > 100 * 1024 * 1024) {
        toast(`File too large: ${f.name}. Maximum size is 100MB.`, "error");
        return;
      }

      clearResult();
      setError("");
      setStatus("idle");
      setProgressPercent(0);
      setProgressMessage("");
      setFile(f);
      setFileBuffer(null);
      setPageCount(0);

      try {
        const buffer = await f.arrayBuffer();
        const count = await workerManager.getPdfPageCount(buffer.slice(0));
        setFileBuffer(buffer);
        setPageCount(count);
      } catch (e: unknown) {
        setError(formatError(e));
        setFile(null);
      }
    },
    [clearResult, toast]
  );

  useWorkflowInput(handleFiles);

  const triggerDownload = useCallback((url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const extractOddPages = useCallback(async () => {
    if (!file || !fileBuffer || oddPageNumbers.length === 0) {
      setError("Please select a valid PDF file first.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearResult();
    setError("");
    setStatus("processing");
    setProgressPercent(0);
    setProgressMessage("Extracting odd pages...");

    try {
      const pagesState = oddPageNumbers.map((pageIndex) => ({
        originalIndex: pageIndex,
        rotation: 0,
      }));

      const outBytes = await workerManager.exportPdfEditor(
        fileBuffer.slice(0),
        pagesState,
        [],
        (p) => {
          if (typeof p.percent === "number") setProgressPercent(p.percent);
          if (p.message) setProgressMessage(p.message);
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        throw new Error("Task cancelled");
      }

      const blob = new Blob([outBytes as unknown as BlobPart], {
        type: "application/pdf",
      });
      const url = createUrl(blob);
      resultUrlRef.current = url;
      const filename = `${file.name.replace(/\.pdf$/i, "")}-odd-pages.pdf`;

      setResult({
        url,
        filename,
        extractedPages: oddPageNumbers.length,
        totalPages: pageCount,
        sizeBytes: blob.size,
      });
      setStatus("complete");
      setProgressPercent(100);
      setProgressMessage("Odd pages extracted");

      triggerDownload(url, filename);
      toast(
        `Extracted ${oddPageNumbers.length} odd page${oddPageNumbers.length !== 1 ? "s" : ""}`,
        "success"
      );

      useWorkflowStore
        .getState()
        .syncToolOutput("odd-pages-extractor", [{ blob, name: filename, type: "pdf" }]);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      if (message === "Task cancelled" || (e instanceof Error && e.name === "AbortError")) {
        setStatus("cancelled");
        setError("Extraction cancelled.");
        setProgressMessage("Cancelled");
      } else {
        setStatus("error");
        const friendly = formatError(e);
        setError(friendly);
        setProgressMessage("");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    clearResult,
    createUrl,
    file,
    fileBuffer,
    oddPageNumbers,
    pageCount,
    toast,
    triggerDownload,
  ]);

  const resetFile = useCallback(() => {
    abortControllerRef.current?.abort();
    clearResult();
    setFile(null);
    setFileBuffer(null);
    setPageCount(0);
    setError("");
    setStatus("idle");
    setProgressPercent(0);
    setProgressMessage("");
  }, [clearResult]);

  const isProcessing = status === "processing";
  const previewList =
    oddPageNumbers.length > 8
      ? `${oddPageNumbers.slice(0, 6).join(", ")}, … ${oddPageNumbers[oddPageNumbers.length - 1]}`
      : oddPageNumbers.join(", ");

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PrivacyBadge message="Local processing – No files uploaded to servers" />
            <StatusBadge
              status={status}
              {...(progressMessage ? { label: progressMessage } : {})}
            />
          </div>

          {!file ? (
            <DropZone
              onFilesSelected={handleFiles}
              accept=".pdf,application/pdf"
              multiple={false}
              title="Extract Odd Pages"
              description="Automatically extract pages 1, 3, 5, ... from your PDF locally"
              icon={<div className="text-4xl" aria-hidden="true">📄</div>}
            />
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4 bg-surface border border-border p-4 rounded-2xl">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-blue/10 text-blue flex items-center justify-center rounded-xl shrink-0">
                    <File className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-text truncate" title={file.name}>
                      {file.name}
                    </p>
                    <p className="text-xs text-text-4 font-semibold tabular-nums">
                      {pageCount} total page{pageCount !== 1 ? "s" : ""} ·{" "}
                      {oddPageNumbers.length} odd page{oddPageNumbers.length !== 1 ? "s" : ""} to extract
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetFile}
                  disabled={isProcessing}
                  className="min-h-11 px-3 rounded-xl text-xs font-bold uppercase tracking-wider text-text-3 hover:text-error hover:bg-error/10 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                >
                  Change File
                </button>
              </div>

              <div className="bg-surface border border-border p-5 rounded-2xl space-y-2">
                <h2 className="text-sm font-bold text-text">Pages Queued for Extraction</h2>
                <p className="text-xs text-text-3 tabular-nums">
                  {oddPageNumbers.length > 0
                    ? `Pages: ${previewList} (${oddPageNumbers.length} of ${pageCount})`
                    : "Detecting pages..."}
                </p>
              </div>

              {isProcessing && (
                <div
                  className="bg-surface border border-border p-4 rounded-2xl space-y-2"
                  aria-live="polite"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-text-2">
                    <span>{progressMessage || "Extracting odd pages..."}</span>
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

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={extractOddPages}
                  disabled={isProcessing || oddPageNumbers.length === 0}
                  className="flex-1 min-h-12 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:opacity-95 active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2"
                >
                  {isProcessing
                    ? "Extracting Odd Pages…"
                    : `Extract ${oddPageNumbers.length} Odd Page${oddPageNumbers.length !== 1 ? "s" : ""}`}
                </button>
                {isProcessing && (
                  <button
                    type="button"
                    onClick={() => abortControllerRef.current?.abort()}
                    className="min-h-12 px-6 py-4 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20 transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              {result && (
                <div
                  aria-live="polite"
                  className="bg-success/10 border border-success/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2
                      className="w-6 h-6 text-success shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-bold text-text text-sm tabular-nums">
                        Extracted {result.extractedPages} odd page
                        {result.extractedPages !== 1 ? "s" : ""} of {result.totalPages} (
                        {formatBytes(result.sizeBytes)})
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
                    <span>Download PDF</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <WorkflowSuggestions />
        </div>
      }
    />
  );
}
