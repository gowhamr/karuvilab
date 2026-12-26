"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { FolderOpen, Download, AlertTriangle, AlertCircle, ShieldAlert, CheckCircle2, RefreshCw, Trash2 } from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { workerManager } from "@/src/workers/manager";
import { blobManager } from "@/src/lib/blob-manager";
import { DEFAULT_ARCHIVE_LIMITS, type ZipInspectResult, type ZipExtractResult, type ZipEntryInfo } from "@/src/lib/archive-security";
import { logger } from "@/src/lib/logger";
import type { TaskProgress } from "@/src/workers/types";

const MAX_ARCHIVE_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

function isSelectable(entry: ZipEntryInfo): boolean {
  return !entry.isDirectory && entry.isSafe && !entry.isEncrypted && !entry.isSymlink && !entry.isDuplicate;
}

function getDownloadBasename(archivePath: string): string {
  const parts = archivePath.split("/");
  return parts[parts.length - 1] || "extracted.bin";
}

export default function ZipExtractorClient() {
  const [archiveFile, setArchiveFile] = useState<File | null>(null);
  const [inspectResult, setInspectResult] = useState<ZipInspectResult | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [extractResult, setExtractResult] = useState<ZipExtractResult | null>(null);
  const [status, setStatus] = useState<"idle" | "inspecting" | "extracting">("idle");
  const [progress, setProgress] = useState<TaskProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const selectableEntries = useMemo(
    () => (inspectResult ? inspectResult.entries.filter(isSelectable) : []),
    [inspectResult]
  );

  const resetAll = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setArchiveFile(null);
    setInspectResult(null);
    setSelectedPaths(new Set());
    setExtractResult(null);
    setStatus("idle");
    setProgress(null);
    setError(null);
  }, []);

  const handleArchiveSelected = useCallback(async (files: FileList | File[]) => {
    const file = files[0];
    if (!file) return;

    if (file.size > MAX_ARCHIVE_UPLOAD_BYTES) {
      setError(`Archive exceeds the ${formatBytes(MAX_ARCHIVE_UPLOAD_BYTES)} browser limit.`);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setArchiveFile(file);
    setInspectResult(null);
    setSelectedPaths(new Set());
    setExtractResult(null);
    setError(null);
    setStatus("inspecting");
    setProgress({ percent: 20, message: "Reading ZIP Central Directory..." });

    try {
      const buffer = await file.arrayBuffer();
      if (controller.signal.aborted) return;

      const info = await workerManager.inspectZip(
        buffer,
        DEFAULT_ARCHIVE_LIMITS,
        controller.signal
      );
      if (controller.signal.aborted) return;

      setInspectResult(info);
      setSelectedPaths(new Set(info.entries.filter(isSelectable).map((e) => e.path)));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to inspect ZIP archive.";
      if (!controller.signal.aborted && msg !== "Task cancelled") {
        logger.error("ZIP inspection failed", { toolId: "zip-extractor", error: err });
        setError(msg);
      }
    } finally {
      if (!controller.signal.aborted) {
        setStatus("idle");
        setProgress(null);
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, []);

  const togglePath = useCallback((path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const handleExtract = useCallback(
    async (mode: "selected" | "all") => {
      if (!archiveFile || !inspectResult) return;

      const pathsToExtract =
        mode === "all"
          ? selectableEntries.map((e) => e.path)
          : Array.from(selectedPaths);

      if (pathsToExtract.length === 0) {
        setError("Select at least one safe file entry to extract.");
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setStatus("extracting");
      setExtractResult(null);
      setError(null);
      setProgress({ percent: 0, message: "Preparing extraction..." });

      try {
        const buffer = await archiveFile.arrayBuffer();
        if (controller.signal.aborted) return;

        const res = await workerManager.extractZip(
          buffer,
          { selectedPaths: pathsToExtract, limits: DEFAULT_ARCHIVE_LIMITS },
          (p) => setProgress(p),
          controller.signal
        );
        if (controller.signal.aborted) return;

        setExtractResult(res);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "ZIP extraction failed.";
        if (!controller.signal.aborted && msg !== "Task cancelled") {
          logger.error("ZIP extraction failed", { toolId: "zip-extractor", error: err });
          setError(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setStatus("idle");
          setProgress(null);
        }
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [archiveFile, inspectResult, selectableEntries, selectedPaths]
  );

  const downloadSingle = useCallback((path: string, data: Uint8Array) => {
    const safeBytes = new Uint8Array(data);
    const blob = new Blob([safeBytes], { type: "application/octet-stream" });
    blobManager.download(blob, getDownloadBasename(path));
  }, []);

  const isBusy = status !== "idle";

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Local inspection & extraction — Central Directory parsed without decompressing payloads" />

      <ToolWorkspace
        layout="stacked"
        input={
          <div className="space-y-4">
            <DropZone
              onFilesSelected={handleArchiveSelected}
              accept=".zip,application/zip,application/x-zip-compressed"
              multiple={false}
              title={archiveFile ? archiveFile.name : "Drop a ZIP archive to inspect"}
              description={
                archiveFile
                  ? formatBytes(archiveFile.size)
                  : `Max ${formatBytes(MAX_ARCHIVE_UPLOAD_BYTES)} · ${DEFAULT_ARCHIVE_LIMITS.maxEntries} entries · ${DEFAULT_ARCHIVE_LIMITS.maxExpansionRatio}:1 bomb guard`
              }
              icon={<FolderOpen className="w-8 h-8" aria-hidden="true" />}
            />

            {archiveFile && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-text-muted tabular-nums">
                  Loaded: <span className="font-mono text-text">{archiveFile.name}</span> ({formatBytes(archiveFile.size)})
                </p>
                <button
                  type="button"
                  onClick={resetAll}
                  className="min-h-11 px-3 rounded-xl bg-error/10 text-error text-xs font-bold flex items-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear Archive
                </button>
              </div>
            )}

            {isBusy && (
              <div aria-live="polite" className="p-4 rounded-xl bg-elevated border border-border flex items-center gap-3">
                <RefreshCw className="w-5 h-5 animate-spin text-primary shrink-0" aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium tabular-nums truncate">
                    {progress?.message || (status === "inspecting" ? "Inspecting..." : "Extracting...")}
                  </p>
                  {progress && (
                    <div className="w-full h-1.5 bg-border rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full w-full bg-primary origin-left transition-transform duration-200"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress.percent / 100))})` }}
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    abortControllerRef.current?.abort();
                    setStatus("idle");
                    setProgress(null);
                  }}
                  className="min-h-11 px-3 rounded-lg bg-error/10 text-error text-xs font-bold hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Cancel
                </button>
              </div>
            )}

            {error && (
              <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
          </div>
        }
        output={
          <div className="space-y-6" aria-live="polite">
            {inspectResult && (
              <div className="space-y-4">
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <dt className="text-text-muted uppercase font-bold">Total Entries</dt>
                    <dd className="text-base font-bold text-text mt-1">{inspectResult.entryCount}</dd>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <dt className="text-text-muted uppercase font-bold">Compressed Data</dt>
                    <dd className="text-base font-bold text-text mt-1">{formatBytes(inspectResult.totalCompressedBytes)}</dd>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <dt className="text-text-muted uppercase font-bold">Declared Uncompressed</dt>
                    <dd className="text-base font-bold text-text mt-1">{formatBytes(inspectResult.totalDeclaredUncompressedBytes)}</dd>
                  </div>
                </dl>

                {inspectResult.warnings.length > 0 && (
                  <div role="alert" className="p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Security & Compatibility Warnings
                    </p>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {inspectResult.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPaths(new Set(selectableEntries.map((e) => e.path)))}
                    disabled={isBusy || selectableEntries.length === 0}
                    className="min-h-11 px-3 rounded-lg bg-surface border border-border text-xs font-bold hover:bg-elevated disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Select All Safe ({selectableEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPaths(new Set())}
                    disabled={isBusy || selectedPaths.size === 0}
                    className="min-h-11 px-3 rounded-lg bg-surface border border-border text-xs font-bold hover:bg-elevated disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Clear Selection
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExtract("selected")}
                    disabled={isBusy || selectedPaths.size === 0}
                    className="min-h-11 px-4 rounded-xl bg-primary text-white text-xs font-bold hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Extract Selected ({selectedPaths.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExtract("all")}
                    disabled={isBusy || selectableEntries.length === 0}
                    className="min-h-11 px-4 rounded-xl bg-surface border border-primary text-primary text-xs font-bold hover:bg-primary/10 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Extract All Safe
                  </button>
                </div>

                <div className="overflow-x-auto border border-border rounded-xl bg-surface">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-elevated border-b border-border text-text-muted uppercase tracking-wider">
                      <tr>
                        <th className="p-3 w-12">Pick</th>
                        <th className="p-3">Entry Path</th>
                        <th className="p-3 whitespace-nowrap">Uncompressed</th>
                        <th className="p-3 whitespace-nowrap">Compressed</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {inspectResult.entries.map((entry, idx) => {
                        const canSelect = isSelectable(entry);
                        const checked = canSelect && selectedPaths.has(entry.path);
                        return (
                          <tr key={`${entry.rawName}-${idx}`}>
                            <td className="p-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canSelect || isBusy}
                                onChange={() => togglePath(entry.path)}
                                aria-label={`Select ${entry.rawName}`}
                                className="w-5 h-5 accent-primary cursor-pointer disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="p-3 font-mono break-all min-w-[160px]">{entry.rawName}</td>
                            <td className="p-3 tabular-nums whitespace-nowrap">{formatBytes(entry.uncompressedSize)}</td>
                            <td className="p-3 tabular-nums whitespace-nowrap">{formatBytes(entry.compressedSize)}</td>
                            <td className="p-3 whitespace-nowrap">
                              {entry.isDirectory ? (
                                <span className="text-text-muted">Folder</span>
                              ) : !entry.isSafe ? (
                                <span className="px-2 py-0.5 rounded bg-error/10 text-error border border-error/25 font-bold">
                                  Blocked: {entry.unsafeReason || "Unsafe"}
                                </span>
                              ) : entry.isEncrypted ? (
                                <span className="px-2 py-0.5 rounded bg-warning/10 text-warning border border-warning/25 font-bold">
                                  Encrypted
                                </span>
                              ) : entry.isSymlink ? (
                                <span className="px-2 py-0.5 rounded bg-warning/10 text-warning border border-warning/25 font-bold">
                                  Symlink
                                </span>
                              ) : entry.isDuplicate ? (
                                <span className="px-2 py-0.5 rounded bg-warning/10 text-warning border border-warning/25 font-bold">
                                  Duplicate
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-success/10 text-success border border-success/25 font-bold">
                                  Safe
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {extractResult && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-success/10 border border-success/25 text-success flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-sm">
                    <p className="font-bold">
                      Extracted {extractResult.files.length} file{extractResult.files.length === 1 ? "" : "s"} ({formatBytes(extractResult.totalExtractedBytes)})
                    </p>
                    <p className="text-xs opacity-90">
                      Click any file below to save it locally via <code>blobManager</code>.
                    </p>
                  </div>
                </div>

                {extractResult.files.length > 0 && (
                  <ul className="border border-border rounded-xl bg-surface divide-y divide-border/50">
                    {extractResult.files.map((file) => (
                      <li key={file.path} className="p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs text-text break-all">{file.path}</p>
                          <p className="text-tiny text-text-muted tabular-nums">{formatBytes(file.size)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadSingle(file.path, file.data)}
                          className="min-h-11 px-4 rounded-lg bg-primary text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          Download
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {extractResult.skipped.length > 0 && (
                  <div role="alert" className="p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs space-y-2">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Skipped Entries ({extractResult.skipped.length})
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      {extractResult.skipped.map((item, idx) => (
                        <li key={`${item.path}-${idx}`} className="break-all">
                          <span className="font-mono">{item.path}</span>: {item.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {!inspectResult && !isBusy && !error && (
              <div className="min-h-40 border border-dashed border-border rounded-2xl p-6 flex items-center justify-center text-center text-sm text-text-muted">
                Drop a ZIP file above to inspect its Central Directory safely before extracting anything.
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
