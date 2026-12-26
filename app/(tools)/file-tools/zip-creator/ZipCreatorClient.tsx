"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { FolderPlus, FileArchive, Trash2, Download, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { workerManager } from "@/src/workers/manager";
import { blobManager } from "@/src/lib/blob-manager";
import { sanitizeArchivePath, DEFAULT_ARCHIVE_LIMITS } from "@/src/lib/archive-security";
import { logger } from "@/src/lib/logger";
import type { TaskProgress } from "@/src/workers/types";

type CompressionLevel = 0 | 1 | 6 | 9;

interface QueuedFile {
  id: string;
  file: File;
  archivePath: string;
  wasRenamed: boolean;
}

interface ZipResult {
  blob: Blob;
  filename: string;
  originalBytes: number;
  compressedBytes: number;
  fileCount: number;
  level: CompressionLevel;
}

const COMPRESSION_PRESETS: Array<{ level: CompressionLevel; label: string; detail: string }> = [
  { level: 0, label: "Store (0)", detail: "No compression — fastest for JPEGs, PDFs, or videos" },
  { level: 1, label: "Fast (1)", detail: "Quick DEFLATE pass with light size reduction" },
  { level: 6, label: "Balanced (6)", detail: "Default DEFLATE ratio and speed trade-off" },
  { level: 9, label: "Maximum (9)", detail: "Slowest — smallest output for text, logs, and code" },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

function makeUniquePath(basePath: string, existing: Set<string>): { path: string; renamed: boolean } {
  if (!existing.has(basePath)) {
    return { path: basePath, renamed: false };
  }
  const slashIdx = basePath.lastIndexOf("/");
  const dir = slashIdx >= 0 ? basePath.slice(0, slashIdx + 1) : "";
  const fileName = slashIdx >= 0 ? basePath.slice(slashIdx + 1) : basePath;
  const dotIdx = fileName.lastIndexOf(".");
  const stem = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx > 0 ? fileName.slice(dotIdx) : "";

  let counter = 1;
  while (existing.has(`${dir}${stem} (${counter})${ext}`)) {
    counter++;
  }
  return { path: `${dir}${stem} (${counter})${ext}`, renamed: true };
}

export default function ZipCreatorClient() {
  const [entries, setEntries] = useState<QueuedFile[]>([]);
  const [archiveName, setArchiveName] = useState("archive.zip");
  const [level, setLevel] = useState<CompressionLevel>(6);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<TaskProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<ZipResult | null>(null);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const totalOriginalBytes = useMemo(
    () => entries.reduce((sum, item) => sum + item.file.size, 0),
    [entries]
  );

  const addFiles = useCallback(
    (incoming: FileList | File[]) => {
      const incomingArr = Array.from(incoming);
      if (incomingArr.length === 0) return;

      setError(null);
      setResult(null);

      setEntries((prev) => {
        const usedPaths = new Set(prev.map((e) => e.archivePath));
        let runningBytes = prev.reduce((sum, e) => sum + e.file.size, 0);
        const added: QueuedFile[] = [];
        let skippedLimit = 0;
        let renamedCount = 0;
        let skippedUnsafe = 0;

        for (const file of incomingArr) {
          if (prev.length + added.length >= DEFAULT_ARCHIVE_LIMITS.maxEntries) {
            skippedLimit++;
            continue;
          }
          if (runningBytes + file.size > DEFAULT_ARCHIVE_LIMITS.maxTotalBytes) {
            skippedLimit++;
            continue;
          }

          const rawRelPath =
            (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          const sanitized = sanitizeArchivePath(rawRelPath);
          if (!sanitized.safe || sanitized.isDirectory) {
            skippedUnsafe++;
            continue;
          }

          const unique = makeUniquePath(sanitized.path, usedPaths);
          usedPaths.add(unique.path);
          if (unique.renamed) renamedCount++;
          runningBytes += file.size;

          added.push({
            id: crypto.randomUUID(),
            file,
            archivePath: unique.path,
            wasRenamed: unique.renamed,
          });
        }

        const msgs: string[] = [];
        if (renamedCount > 0) {
          msgs.push(`${renamedCount} duplicate path(s) were automatically renamed.`);
        }
        if (skippedUnsafe > 0) {
          msgs.push(`${skippedUnsafe} file(s) with unsafe relative paths were skipped.`);
        }
        if (skippedLimit > 0) {
          msgs.push(
            `${skippedLimit} file(s) exceeded the ${DEFAULT_ARCHIVE_LIMITS.maxEntries}-file or ${formatBytes(DEFAULT_ARCHIVE_LIMITS.maxTotalBytes)} browser memory limit.`
          );
        }
        setNotice(msgs.length > 0 ? msgs.join(" ") : null);

        return [...prev, ...added];
      });
    },
    []
  );

  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setResult(null);
  }, []);

  const clearAll = useCallback(() => {
    abortControllerRef.current?.abort();
    setEntries([]);
    setResult(null);
    setError(null);
    setNotice(null);
    setIsProcessing(false);
    setProgress(null);
  }, []);

  const handleBuildZip = useCallback(async () => {
    if (entries.length === 0) {
      setError("Add at least one file or folder before creating a ZIP archive.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setResult(null);
    setProgress({ percent: 0, message: "Reading selected files..." });

    try {
      const zipInput: Record<string, Uint8Array> = {};
      for (let i = 0; i < entries.length; i++) {
        if (controller.signal.aborted) {
          throw new Error("Task cancelled");
        }
        const entry = entries[i]!;
        const buffer = await entry.file.arrayBuffer();
        zipInput[entry.archivePath] = new Uint8Array(buffer);
        setProgress({
          percent: Math.round(((i + 1) / entries.length) * 40),
          message: `Staged ${i + 1}/${entries.length}: ${entry.archivePath}`,
        });
      }

      const zipped = await workerManager.runZip(
        zipInput,
        (p) => setProgress({ percent: 40 + Math.round(p.percent * 0.6), message: p.message || "Compressing..." }),
        controller.signal,
        { level }
      );

      if (controller.signal.aborted) return;

      const trimmedName = archiveName.trim() || "archive.zip";
      const safeFilename = trimmedName.toLowerCase().endsWith(".zip")
        ? trimmedName
        : `${trimmedName}.zip`;
      const outBytes = new Uint8Array(zipped);
      const blob = new Blob([outBytes], { type: "application/zip" });

      setResult({
        blob,
        filename: safeFilename,
        originalBytes: totalOriginalBytes,
        compressedBytes: blob.size,
        fileCount: entries.length,
        level,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create ZIP archive.";
      if (!controller.signal.aborted && msg !== "Task cancelled") {
        logger.error("ZIP creation failed", { toolId: "zip-creator", error: err });
        setError(msg);
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
        setProgress(null);
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [entries, archiveName, level, totalOriginalBytes]);

  const handleDownload = useCallback(() => {
    if (!result) return;
    blobManager.download(result.blob, result.filename);
  }, [result]);

  const ratioDelta = result && result.originalBytes > 0
    ? ((result.originalBytes - result.compressedBytes) / result.originalBytes) * 100
    : 0;

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Local Web Worker archiving — zero files leave your browser" />

      <ToolWorkspace
        layout="split"
        input={
          <div className="space-y-4">
            <DropZone
              onFilesSelected={addFiles}
              accept="*"
              multiple
              title="Drop files to package into a ZIP"
              description={`Up to ${DEFAULT_ARCHIVE_LIMITS.maxEntries} files / ${formatBytes(DEFAULT_ARCHIVE_LIMITS.maxTotalBytes)} total`}
              icon={<FileArchive className="w-8 h-8" aria-hidden="true" />}
            />

            <div className="flex flex-wrap gap-3">
              <input
                ref={folderInputRef}
                type="file"
                webkitdirectory=""
                directory=""
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
                aria-label="Add folder to ZIP archive"
              />
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                disabled={isProcessing}
                className="min-h-11 px-4 rounded-xl bg-surface border border-border text-sm font-semibold flex items-center gap-2 hover:bg-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <FolderPlus className="w-4 h-4" aria-hidden="true" />
                Add Folder (Preserves Paths)
              </button>

              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="min-h-11 px-4 rounded-xl bg-error/10 text-error text-sm font-semibold hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Clear All ({entries.length})
                </button>
              )}
            </div>

            {notice && (
              <p role="status" className="text-xs text-warning bg-warning/10 border border-warning/30 rounded-xl p-3">
                {notice}
              </p>
            )}

            {entries.length > 0 && (
              <div className="border border-border rounded-xl bg-surface overflow-hidden">
                <div className="px-4 py-2.5 bg-elevated border-b border-border flex items-center justify-between text-xs font-semibold text-text-muted tabular-nums">
                  <span>{entries.length} queued file{entries.length === 1 ? "" : "s"}</span>
                  <span>{formatBytes(totalOriginalBytes)}</span>
                </div>
                <ul className="max-h-60 overflow-y-auto divide-y divide-border/50">
                  {entries.map((entry) => (
                    <li key={entry.id} className="px-4 py-2 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-text truncate" title={entry.archivePath}>
                          {entry.archivePath}
                          {entry.wasRenamed ? " (renamed)" : ""}
                        </p>
                        <p className="text-tiny text-text-muted tabular-nums">{formatBytes(entry.file.size)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.id)}
                        disabled={isProcessing}
                        aria-label={`Remove ${entry.archivePath}`}
                        className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-text-muted hover:text-error disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        }
        optionsPanel={
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="zip-creator-filename" className="text-sm font-bold text-text-2 block">
                Archive Filename
              </label>
              <input
                id="zip-creator-filename"
                type="text"
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
                placeholder="archive.zip"
                className="w-full min-h-11 px-3 rounded-xl bg-bg border border-border text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>

            <div className="space-y-2">
              <span className="text-sm font-bold text-text-2 block">Compression Level</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="ZIP compression level">
                {COMPRESSION_PRESETS.map((preset) => (
                  <button
                    key={preset.level}
                    type="button"
                    aria-pressed={level === preset.level}
                    onClick={() => setLevel(preset.level)}
                    disabled={isProcessing}
                    className={`min-h-11 p-3 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      level === preset.level
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-bg border-border text-text-2 hover:border-primary/40"
                    }`}
                  >
                    <span className="block text-xs font-bold">{preset.label}</span>
                    <span className="block text-tiny text-text-muted mt-0.5">{preset.detail}</span>
                  </button>
                ))}
              </div>
            </div>

            <p role="note" className="text-xs text-text-muted bg-elevated border border-border rounded-xl p-3">
              Standard unencrypted ZIP (STORE/DEFLATE via <code>fflate</code>). To protect sensitive contents with a password, encrypt the resulting archive separately using AES-256-GCM before sharing.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleBuildZip}
                disabled={entries.length === 0 || isProcessing}
                className="flex-1 min-h-12 px-5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Creating ZIP...</span>
                  </>
                ) : (
                  <>
                    <FileArchive className="w-4 h-4" aria-hidden="true" />
                    <span>Create ZIP Archive</span>
                  </>
                )}
              </button>

              {isProcessing && (
                <button
                  type="button"
                  onClick={() => {
                    abortControllerRef.current?.abort();
                    setIsProcessing(false);
                    setProgress(null);
                  }}
                  className="min-h-12 px-4 rounded-xl bg-error/10 text-error font-bold text-sm hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        }
        output={
          <div className="space-y-4" aria-live="polite">
            {isProcessing && progress && (
              <div className="p-4 rounded-xl bg-elevated border border-border space-y-2">
                <p className="text-xs font-semibold text-text tabular-nums">
                  {progress.message || "Working..."} ({progress.percent}%)
                </p>
                <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
                  <div
                    className="h-full w-full bg-primary origin-left transition-transform duration-200"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress.percent / 100))})` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {result ? (
              <div className="p-5 rounded-2xl bg-success/10 border border-success/25 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-success shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="font-bold text-text text-base break-all">{result.filename}</h2>
                    <p className="text-xs text-text-muted tabular-nums">
                      {result.fileCount} file{result.fileCount === 1 ? "" : "s"} · Level {result.level}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <dt className="text-text-muted uppercase font-bold">Original Size</dt>
                    <dd className="text-sm font-bold text-text mt-1">{formatBytes(result.originalBytes)}</dd>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <dt className="text-text-muted uppercase font-bold">ZIP Size</dt>
                    <dd className="text-sm font-bold text-text mt-1">{formatBytes(result.compressedBytes)}</dd>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <dt className="text-text-muted uppercase font-bold">Change</dt>
                    <dd className="text-sm font-bold text-text mt-1">
                      {ratioDelta >= 0 ? `-${ratioDelta.toFixed(1)}% saved` : `+${Math.abs(ratioDelta).toFixed(1)}% larger`}
                    </dd>
                  </div>
                </dl>

                {result.compressedBytes > result.originalBytes && (
                  <p className="text-xs text-warning bg-warning/10 border border-warning/25 rounded-xl p-3">
                    Archive is slightly larger than the inputs because already-compressed formats (JPEG, PNG, PDF, MP4, DOCX) cannot be compressed further and ZIP adds small directory headers. Try <strong>Store (0)</strong> for faster packaging.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full min-h-12 rounded-xl bg-success text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download {result.filename}
                </button>
              </div>
            ) : !isProcessing && !error ? (
              <div className="min-h-48 border border-dashed border-border rounded-2xl p-6 flex items-center justify-center text-center text-sm text-text-muted">
                Add files or a folder, choose a compression level, and click Create ZIP Archive.
              </div>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
