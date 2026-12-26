"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { FolderOpen, Files, Loader2, Copy, Check, Trash2, ShieldCheck, X } from "lucide-react";
import {
  findDuplicateFiles,
  type DuplicateCandidateFile,
  type DuplicateScanProgress,
  type DuplicateScanResult,
} from "@/src/lib/duplicate-finder";
import { copyToClipboard } from "@/src/lib/clipboard";
import { logger } from "@/src/lib/logger";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export default function DuplicateFinderClient() {
  const [candidates, setCandidates] = useState<DuplicateCandidateFile[]>([]);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<DuplicateScanProgress | null>(null);
  const [result, setResult] = useState<DuplicateScanResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const toCandidates = useCallback((fileList: FileList | null): DuplicateCandidateFile[] => {
    if (!fileList) return [];
    const list: DuplicateCandidateFile[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i]!;
      const relPath = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
      list.push({
        id: `${i}-${f.name}-${f.size}-${f.lastModified}`,
        path: relPath || f.name,
        size: f.size,
        blob: f,
      });
    }
    return list;
  }, []);

  const handleSelectFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      abortRef.current?.abort();
      setCandidates(toCandidates(fileList));
      setResult(null);
      setProgress(null);
      setError("");
      setCopied(false);
    },
    [toCandidates]
  );

  const handleScan = useCallback(async () => {
    if (candidates.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScanning(true);
    setError("");
    setResult(null);
    setCopied(false);
    setProgress({ percent: 0, phase: "grouping", hashedCount: 0, totalToHash: 0 });

    try {
      const scanResult = await findDuplicateFiles(candidates, {
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      if (!controller.signal.aborted) {
        setResult(scanResult);
      }
    } catch (e: unknown) {
      const isAbort =
        e instanceof Error && (e.name === "AbortError" || e.message === "Operation aborted");
      if (isAbort) {
        setError("Scan cancelled.");
      } else {
        logger.error("Duplicate scan failed", { toolId: "duplicate-finder", action: "scan", error: e });
        setError(e instanceof Error ? e.message : "Failed to scan files for duplicates.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setScanning(false);
    }
  }, [candidates]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setScanning(false);
  }, []);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    setCandidates([]);
    setResult(null);
    setProgress(null);
    setError("");
    setCopied(false);
    if (filesInputRef.current) filesInputRef.current.value = "";
    if (folderInputRef.current) folderInputRef.current.value = "";
  }, []);

  const handleCopyReport = useCallback(async () => {
    if (!result) return;
    const lines = [
      `KaruviLab Duplicate File Report`,
      `Total files: ${result.totalFiles} | Unique sizes skipped: ${result.uniqueSizeSkipped} | Hashed: ${result.hashedFiles}`,
      `Duplicate groups: ${result.groups.length} | Extra copies: ${result.duplicateFileCount} | Reclaimable: ${formatBytes(result.totalWastedBytes)}`,
      "",
      ...result.groups.flatMap((g, idx) => [
        `Group ${idx + 1} (${g.files.length} files × ${formatBytes(g.size)}, wasted ${formatBytes(g.wastedBytes)})`,
        `SHA-256: ${g.sha256}`,
        ...g.files.map((f) => `  - ${f.path}`),
        "",
      ]),
    ];
    const ok = await copyToClipboard(lines.join("\n"));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }, [result]);

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Picker Panel */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-text">Select Files or Folder</h2>
          <p className="text-xs text-text-3">
            Read-only local scan: unique byte sizes are skipped without reading disk contents; only same-size files are streamed in 5 MiB chunks for SHA-256 verification. Browsers cannot delete local files directly.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={scanning}
            onClick={() => filesInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Files className="w-4 h-4" aria-hidden="true" />
            <span>Select Files</span>
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={() => folderInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl bg-bg border border-border text-text text-xs font-bold inline-flex items-center gap-2 hover:bg-surface-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <FolderOpen className="w-4 h-4" aria-hidden="true" />
            <span>Select Folder</span>
          </button>
          {candidates.length > 0 && !scanning && (
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[44px] px-3 rounded-xl border border-border bg-bg text-text-3 hover:text-error text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
          <input
            ref={filesInputRef}
            type="file"
            multiple
            onChange={(e) => handleSelectFiles(e.target.files)}
            className="hidden"
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            onChange={(e) => handleSelectFiles(e.target.files)}
            className="hidden"
          />
        </div>

        {candidates.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <span className="text-xs font-mono text-text-2">
              {candidates.length} file{candidates.length !== 1 ? "s" : ""} queued (
              {formatBytes(candidates.reduce((sum, f) => sum + f.size, 0))})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleScan}
                disabled={scanning}
                className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {scanning && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{scanning ? "Scanning..." : "Find Duplicates"}</span>
              </button>
              {scanning && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="min-h-[44px] px-4 rounded-xl bg-error/10 text-error border border-error/20 text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          </div>
        )}

        {scanning && progress && (
          <div role="status" aria-live="polite" className="space-y-2 pt-2 border-t border-border">
            <div className="flex justify-between text-xs text-text-2 font-mono">
              <span className="truncate max-w-[75%]">
                {progress.phase === "grouping"
                  ? "Grouping by byte size..."
                  : `Hashing (${progress.hashedCount}/${progress.totalToHash}): ${progress.currentPath ?? ""}`}
              </span>
              <span className="tabular-nums">{progress.percent}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-bg border border-border overflow-hidden">
              <div
                className="h-full w-full bg-primary origin-left transition-transform duration-150"
                style={{ transform: `scaleX(${progress.percent / 100})` }}
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {[
              { k: "Total Files", v: String(result.totalFiles) },
              { k: "Unique Sizes Skipped", v: String(result.uniqueSizeSkipped) },
              { k: "Files Hashed", v: String(result.hashedFiles) },
              { k: "Duplicate Copies", v: String(result.duplicateFileCount) },
              { k: "Reclaimable Space", v: formatBytes(result.totalWastedBytes) },
            ].map((item) => (
              <div key={item.k} className="bg-surface border border-border rounded-xl p-3">
                <dt className="text-[11px] uppercase tracking-wider text-text-3 font-semibold">{item.k}</dt>
                <dd className="text-sm font-mono font-bold text-text mt-0.5 tabular-nums">{item.v}</dd>
              </div>
            ))}
          </dl>

          {result.groups.length === 0 ? (
            <div className="bg-surface border border-success/40 rounded-2xl p-5 flex items-center gap-3 text-sm text-text">
              <ShieldCheck className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
              <span>No exact binary duplicates found among the {result.totalFiles} selected files.</span>
            </div>
          ) : (
            <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-text">
                  {result.groups.length} Duplicate Group{result.groups.length !== 1 ? "s" : ""} (sorted by wasted bytes)
                </h3>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="min-h-[40px] px-3 rounded-xl border border-border bg-bg text-text text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{copied ? "Copied Report" : "Copy Report"}</span>
                </button>
              </div>

              <div className="space-y-3">
                {result.groups.map((group, idx) => (
                  <div key={group.sha256} className="bg-bg border border-border rounded-xl p-3.5 space-y-2">
                    <div className="flex flex-wrap justify-between gap-2 text-xs">
                      <span className="font-bold text-text">
                        Group {idx + 1} · {group.files.length} identical copies × {formatBytes(group.size)}
                      </span>
                      <span className="font-mono text-warning font-semibold">
                        Wasted: {formatBytes(group.wastedBytes)}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-text-3 break-all">
                      SHA-256: {group.sha256}
                    </p>
                    <ul className="space-y-1 text-xs font-mono text-text-2">
                      {group.files.map((f) => (
                        <li key={f.id} className="break-all bg-surface border border-border/60 rounded-lg px-2.5 py-1.5">
                          {f.path}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
