"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  Scissors,
  GitMerge,
  FileJson,
  FileArchive,
  Download,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { blobManager } from "@/src/lib/blob-manager";
import {
  splitFileIntoChunks,
  parseSplitManifest,
  joinFileChunks,
  MIN_SPLIT_CHUNK_SIZE,
  DEFAULT_SPLIT_CHUNK_SIZE,
  MAX_SPLIT_CHUNKS,
  type SplitManifestV1,
  type SplitFileResult,
  type JoinFileResult,
  type SplitFileProgress,
} from "@/src/lib/file-split-join";
import { logger } from "@/src/lib/logger";

type ActiveTab = "split" | "join";

interface JoinUploadedPart {
  id: string;
  file: File;
}

const MAX_FILE_BYTES = 250 * 1024 * 1024; // 250 MB cap
const MAX_MANIFEST_BYTES = 5 * 1024 * 1024; // 5 MB safety cap for JSON manifest
const INITIAL_VISIBLE_PARTS = 100;

const CHUNK_PRESETS: ReadonlyArray<{ bytes: number; label: string; detail: string }> = [
  { bytes: 64 * 1024, label: "64 KB", detail: "Fine-grained parts" },
  { bytes: 256 * 1024, label: "256 KB", detail: "Small attachments" },
  { bytes: 1024 * 1024, label: "1 MB", detail: "Balanced default" },
  { bytes: 5 * 1024 * 1024, label: "5 MB", detail: "Fewer part files" },
  { bytes: 10 * 1024 * 1024, label: "10 MB", detail: "Large file splits" },
];

const WORKSPACE_TABS: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
  { id: "split", label: "Split File", icon: <Scissors className="w-4 h-4" aria-hidden="true" /> },
  { id: "join", label: "Join & Verify", icon: <GitMerge className="w-4 h-4" aria-hidden="true" /> },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && (err.name === "AbortError" || err.message === "Task cancelled")) {
    return true;
  }
  return false;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function shortenHash(hex: string): string {
  if (hex.length <= 20) return hex;
  return `${hex.slice(0, 12)}…${hex.slice(-8)}`;
}

export default function FileSplitJoinClient() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("split");

  // Split state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [chunkSize, setChunkSize] = useState<number>(DEFAULT_SPLIT_CHUNK_SIZE);
  const [isSplitting, setIsSplitting] = useState(false);
  const [splitProgress, setSplitProgress] = useState<SplitFileProgress | null>(null);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [splitNotice, setSplitNotice] = useState<string | null>(null);
  const [splitResult, setSplitResult] = useState<SplitFileResult | null>(null);
  const [showAllParts, setShowAllParts] = useState(false);

  // Split ZIP bundling state
  const [isZipping, setIsZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState<SplitFileProgress | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  // Join state
  const [manifestFileName, setManifestFileName] = useState<string | null>(null);
  const [manifest, setManifest] = useState<SplitManifestV1 | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [joinParts, setJoinParts] = useState<JoinUploadedPart[]>([]);
  const [isJoining, setIsJoining] = useState(false);
  const [joinProgress, setJoinProgress] = useState<SplitFileProgress | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinNotice, setJoinNotice] = useState<string | null>(null);
  const [joinResult, setJoinResult] = useState<JoinFileResult | null>(null);

  const splitAbortRef = useRef<AbortController | null>(null);
  const zipAbortRef = useRef<AbortController | null>(null);
  const joinAbortRef = useRef<AbortController | null>(null);
  const joinPartsInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      splitAbortRef.current?.abort();
      zipAbortRef.current?.abort();
      joinAbortRef.current?.abort();
    };
  }, []);

  const estimatedChunkCount = useMemo(() => {
    if (!selectedFile) return 0;
    return Math.max(1, Math.ceil(selectedFile.size / chunkSize));
  }, [selectedFile, chunkSize]);

  const exceedsMaxChunks = estimatedChunkCount > MAX_SPLIT_CHUNKS;

  const visibleChunks = useMemo(() => {
    if (!splitResult) return [];
    if (showAllParts || splitResult.chunks.length <= INITIAL_VISIBLE_PARTS) {
      return splitResult.chunks;
    }
    return splitResult.chunks.slice(0, INITIAL_VISIBLE_PARTS);
  }, [splitResult, showAllParts]);

  const hiddenChunkCount = splitResult ? Math.max(0, splitResult.chunks.length - visibleChunks.length) : 0;

  // Live join diagnostics comparing manifest expectations against uploaded files
  const joinDiagnostics = useMemo(() => {
    if (!manifest) return null;

    const expectedByName = new Map(manifest.chunks.map((c) => [c.name, c]));
    const uploadedByName = new Map<string, JoinUploadedPart[]>();

    for (const part of joinParts) {
      const list = uploadedByName.get(part.file.name);
      if (list) {
        list.push(part);
      } else {
        uploadedByName.set(part.file.name, [part]);
      }
    }

    const matched: string[] = [];
    const sizeMismatched: Array<{ name: string; expected: number; actual: number }> = [];
    const missing: string[] = [];
    const duplicates: string[] = [];

    for (const expected of manifest.chunks) {
      const hits = uploadedByName.get(expected.name);
      if (!hits || hits.length === 0) {
        missing.push(expected.name);
      } else if (hits.length > 1) {
        duplicates.push(expected.name);
      } else {
        const hit = hits[0]!;
        if (hit.file.size !== expected.size) {
          sizeMismatched.push({
            name: expected.name,
            expected: expected.size,
            actual: hit.file.size,
          });
        } else {
          matched.push(expected.name);
        }
      }
    }

    const extra: string[] = [];
    for (const [name, hits] of uploadedByName.entries()) {
      if (!expectedByName.has(name)) {
        extra.push(name);
      } else if (hits.length > 1 && !duplicates.includes(name)) {
        duplicates.push(name);
      }
    }

    return { matched, missing, extra, duplicates, sizeMismatched };
  }, [manifest, joinParts]);

  const handleSelectSplitFile = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;

    splitAbortRef.current?.abort();
    zipAbortRef.current?.abort();
    setSplitResult(null);
    setSplitProgress(null);
    setZipProgress(null);
    setZipError(null);
    setSplitNotice(null);
    setShowAllParts(false);

    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setSplitError(`File exceeds the ${formatBytes(MAX_FILE_BYTES)} browser limit.`);
      return;
    }

    setSplitError(null);
    setSelectedFile(file);
  }, []);

  const handleClearSplit = useCallback(() => {
    splitAbortRef.current?.abort();
    zipAbortRef.current?.abort();
    setSelectedFile(null);
    setSplitResult(null);
    setSplitError(null);
    setSplitNotice(null);
    setSplitProgress(null);
    setIsSplitting(false);
    setIsZipping(false);
    setZipProgress(null);
    setZipError(null);
    setShowAllParts(false);
  }, []);

  const handleCancelSplit = useCallback(() => {
    splitAbortRef.current?.abort();
    splitAbortRef.current = null;
    setIsSplitting(false);
    setSplitProgress(null);
    setSplitNotice("Split operation cancelled.");
  }, []);

  const handleRunSplit = useCallback(async () => {
    if (!selectedFile) {
      setSplitError("Select a file before splitting.");
      return;
    }
    if (selectedFile.size > MAX_FILE_BYTES) {
      setSplitError(`File exceeds the ${formatBytes(MAX_FILE_BYTES)} browser limit.`);
      return;
    }
    if (chunkSize < MIN_SPLIT_CHUNK_SIZE) {
      setSplitError(`Chunk size must be at least ${formatBytes(MIN_SPLIT_CHUNK_SIZE)}.`);
      return;
    }

    splitAbortRef.current?.abort();
    zipAbortRef.current?.abort();
    const controller = new AbortController();
    splitAbortRef.current = controller;

    setIsSplitting(true);
    setIsZipping(false);
    setSplitError(null);
    setSplitNotice(null);
    setZipError(null);
    setZipProgress(null);
    setSplitResult(null);
    setShowAllParts(false);
    setSplitProgress({
      percent: 0,
      completedBytes: 0,
      totalBytes: selectedFile.size,
      message: "Preparing streaming SHA-256 hasher…",
    });

    try {
      const result = await splitFileIntoChunks(selectedFile, {
        fileName: selectedFile.name,
        mimeType: selectedFile.type || "application/octet-stream",
        chunkSize,
        signal: controller.signal,
        onProgress: (p) => {
          if (!controller.signal.aborted) {
            setSplitProgress(p);
          }
        },
      });

      if (!controller.signal.aborted) {
        setSplitResult(result);
      }
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) {
        return;
      }
      logger.error("File split failed", { toolId: "file-split-join", action: "split", error: err });
      setSplitError(err instanceof Error ? err.message : "Failed to split file.");
    } finally {
      if (splitAbortRef.current === controller) {
        splitAbortRef.current = null;
        setIsSplitting(false);
        setSplitProgress(null);
      }
    }
  }, [selectedFile, chunkSize]);

  const handleDownloadManifest = useCallback(() => {
    if (!splitResult) return;
    blobManager.download(splitResult.manifestBlob, splitResult.manifestFileName);
  }, [splitResult]);

  const handleDownloadChunk = useCallback((blob: Blob, name: string) => {
    blobManager.download(blob, name);
  }, []);

  const handleCancelZip = useCallback(() => {
    zipAbortRef.current?.abort();
    zipAbortRef.current = null;
    setIsZipping(false);
    setZipProgress(null);
    setSplitNotice("ZIP packaging cancelled.");
  }, []);

  const handleDownloadAllAsZip = useCallback(async () => {
    if (!splitResult) return;

    zipAbortRef.current?.abort();
    const controller = new AbortController();
    zipAbortRef.current = controller;

    setIsZipping(true);
    setZipError(null);
    setSplitNotice(null);
    setZipProgress({
      percent: 0,
      completedBytes: 0,
      totalBytes: splitResult.chunks.length,
      message: "Staging manifest and parts for Web Worker…",
    });

    try {
      const zipInput: Record<string, Uint8Array> = {};
      const transferList: ArrayBuffer[] = [];

      const manifestBuffer = await splitResult.manifestBlob.arrayBuffer();
      if (controller.signal.aborted) {
        throw new DOMException("Operation aborted", "AbortError");
      }
      zipInput[splitResult.manifestFileName] = new Uint8Array(manifestBuffer);
      transferList.push(manifestBuffer);

      for (let i = 0; i < splitResult.chunks.length; i++) {
        if (controller.signal.aborted) {
          throw new DOMException("Operation aborted", "AbortError");
        }
        const chunk = splitResult.chunks[i]!;
        const buffer = await chunk.blob.arrayBuffer();
        zipInput[chunk.name] = new Uint8Array(buffer);
        transferList.push(buffer);
        setZipProgress({
          percent: Math.round(((i + 1) / splitResult.chunks.length) * 40),
          completedBytes: i + 1,
          totalBytes: splitResult.chunks.length,
          message: `Staged part ${i + 1} of ${splitResult.chunks.length} for ZIP…`,
        });
      }

      const zipBytes = await workerOrchestrator.dispatch<Uint8Array>(
        "createZip",
        [zipInput, { level: 0 }],
        transferList,
        (p) => {
          if (!controller.signal.aborted) {
            setZipProgress({
              percent: 40 + Math.round(clampPercent(p.percent) * 0.6),
              completedBytes: splitResult.chunks.length,
              totalBytes: splitResult.chunks.length,
              message: p.message || "Packaging ZIP in Web Worker…",
            });
          }
        },
        controller.signal,
        false,
        0,
        undefined,
        120000
      );

      if (controller.signal.aborted) return;

      const safeZipBytes = new Uint8Array(zipBytes);
      const zipBlob = new Blob([safeZipBytes], { type: "application/zip" });
      blobManager.download(zipBlob, `${splitResult.manifest.fileName}.kvsplit.zip`);
      setSplitNotice(
        `Packaged ${splitResult.chunks.length} part(s) + manifest (${formatBytes(zipBlob.size)}) as an uncompressed STORE ZIP.`
      );
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) {
        return;
      }
      logger.error("Split ZIP packaging failed", {
        toolId: "file-split-join",
        action: "createZip",
        error: err,
      });
      setZipError(err instanceof Error ? err.message : "Failed to package parts into a ZIP archive.");
    } finally {
      if (zipAbortRef.current === controller) {
        zipAbortRef.current = null;
        setIsZipping(false);
        setZipProgress(null);
      }
    }
  }, [splitResult]);

  // Join handlers
  const handleSelectManifest = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    joinAbortRef.current?.abort();
    setJoinResult(null);
    setJoinError(null);
    setJoinNotice(null);
    setJoinProgress(null);

    if (file.size > MAX_MANIFEST_BYTES) {
      setManifest(null);
      setManifestFileName(null);
      setManifestError(`Manifest file exceeds the ${formatBytes(MAX_MANIFEST_BYTES)} safety limit.`);
      return;
    }

    try {
      const rawJson = await file.text();
      const parsed = parseSplitManifest(rawJson);
      setManifest(parsed);
      setManifestFileName(file.name);
      setManifestError(null);
    } catch (err: unknown) {
      logger.error("Manifest parse failed", {
        toolId: "file-split-join",
        action: "parseManifest",
        error: err,
      });
      setManifest(null);
      setManifestFileName(null);
      setManifestError(err instanceof Error ? err.message : "Failed to parse split manifest.");
    }
  }, []);

  const handleClearManifest = useCallback(() => {
    joinAbortRef.current?.abort();
    setManifest(null);
    setManifestFileName(null);
    setManifestError(null);
    setJoinResult(null);
    setJoinError(null);
    setJoinNotice(null);
    setJoinProgress(null);
    setIsJoining(false);
  }, []);

  const handleAddJoinParts = useCallback((files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    setJoinError(null);
    setJoinNotice(null);
    setJoinResult(null);
    setJoinParts((prev) => [
      ...prev,
      ...incoming.map((file) => ({ id: crypto.randomUUID(), file })),
    ]);
  }, []);

  const handleRemoveJoinPart = useCallback((id: string) => {
    setJoinParts((prev) => prev.filter((item) => item.id !== id));
    setJoinError(null);
    setJoinResult(null);
  }, []);

  const handleClearJoinParts = useCallback(() => {
    joinAbortRef.current?.abort();
    setJoinParts([]);
    setJoinError(null);
    setJoinNotice(null);
    setJoinResult(null);
    setJoinProgress(null);
    setIsJoining(false);
  }, []);

  const handleCancelJoin = useCallback(() => {
    joinAbortRef.current?.abort();
    joinAbortRef.current = null;
    setIsJoining(false);
    setJoinProgress(null);
    setJoinNotice("Join operation cancelled.");
  }, []);

  const handleRunJoin = useCallback(async () => {
    if (!manifest) {
      setJoinError("Upload a valid .kvsplit.json manifest before joining.");
      return;
    }
    if (joinParts.length === 0) {
      setJoinError("Upload the split chunk files before joining.");
      return;
    }

    joinAbortRef.current?.abort();
    const controller = new AbortController();
    joinAbortRef.current = controller;

    setIsJoining(true);
    setJoinError(null);
    setJoinNotice(null);
    setJoinResult(null);
    setJoinProgress({
      percent: 0,
      completedBytes: 0,
      totalBytes: manifest.totalSize,
      message: "Validating chunk list and verifying SHA-256 digests…",
    });

    try {
      const result = await joinFileChunks(
        manifest,
        joinParts.map((item) => ({ name: item.file.name, blob: item.file })),
        {
          signal: controller.signal,
          onProgress: (p) => {
            if (!controller.signal.aborted) {
              setJoinProgress(p);
            }
          },
        }
      );

      if (!controller.signal.aborted) {
        setJoinResult(result);
      }
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) {
        return;
      }
      logger.error("File join failed", { toolId: "file-split-join", action: "join", error: err });
      setJoinError(err instanceof Error ? err.message : "Failed to join and verify chunk files.");
    } finally {
      if (joinAbortRef.current === controller) {
        joinAbortRef.current = null;
        setIsJoining(false);
        setJoinProgress(null);
      }
    }
  }, [manifest, joinParts]);

  const handleDownloadJoinedFile = useCallback(() => {
    if (!joinResult) return;
    blobManager.download(joinResult.blob, joinResult.fileName);
  }, [joinResult]);

  const handleTabChange = useCallback((nextTab: ActiveTab) => {
    setActiveTab(nextTab);
  }, []);

  const totalJoinPartBytes = useMemo(
    () => joinParts.reduce((sum, item) => sum + item.file.size, 0),
    [joinParts]
  );

  const splitTabContent = {
    input: (
      <div className="space-y-4 min-w-0 max-w-full">
        <DropZone
          onFilesSelected={handleSelectSplitFile}
          accept="*"
          multiple={false}
          maxSize={MAX_FILE_BYTES}
          title="Drop a file to split into verified parts"
          description={`Any binary file up to ${formatBytes(MAX_FILE_BYTES)}`}
          icon={<Scissors className="w-8 h-8" aria-hidden="true" />}
        />

        {selectedFile && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-elevated border border-border flex items-start justify-between gap-3 min-w-0 max-w-full">
            <div className="min-w-0">
              <p className="font-mono text-xs sm:text-sm font-bold text-text break-all">
                {selectedFile.name}
              </p>
              <p className="text-xs text-text-muted mt-1 tabular-nums">
                {formatBytes(selectedFile.size)} · {selectedFile.type || "application/octet-stream"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearSplit}
              aria-label="Remove selected file"
              className="min-h-11 min-w-11 shrink-0 rounded-lg flex items-center justify-center text-text-muted hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    ),
    optionsPanel: (
      <div className="space-y-4 min-w-0 max-w-full">
        <div className="space-y-2">
          <span className="text-sm font-bold text-text-2 block">Chunk Size Preset</span>
          <div
            className="grid grid-cols-2 sm:grid-cols-3 gap-2 min-w-0 max-w-full"
            role="group"
            aria-label="Chunk size presets"
          >
            {CHUNK_PRESETS.map((preset) => {
              const isSelected = chunkSize === preset.bytes;
              return (
                <button
                  key={preset.bytes}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={isSplitting || isZipping}
                  onClick={() => {
                    setChunkSize(preset.bytes);
                    setSplitError(null);
                  }}
                  className={`min-h-11 px-3 py-2 rounded-xl border text-left transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-50 ${
                    isSelected
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-bg border-border text-text-2 hover:border-primary/40"
                  }`}
                >
                  <span className="block text-xs font-bold tabular-nums">{preset.label}</span>
                  <span className="block text-tiny text-text-muted mt-0.5 truncate">{preset.detail}</span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-text-muted tabular-nums">
            Minimum chunk size: {formatBytes(MIN_SPLIT_CHUNK_SIZE)} · Max chunks: {MAX_SPLIT_CHUNKS}.
            {selectedFile && (
              <>
                {" "}Estimated output: <strong>{estimatedChunkCount}</strong> part
                {estimatedChunkCount === 1 ? "" : "s"}.
              </>
            )}
          </p>
        </div>

        {exceedsMaxChunks && selectedFile && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {estimatedChunkCount} chunks exceeds the {MAX_SPLIT_CHUNKS}-chunk limit. Choose a larger
              chunk size preset before splitting.
            </span>
          </div>
        )}

        <p role="note" className="text-xs text-text-muted bg-elevated border border-border rounded-xl p-3">
          Split parts are <strong>unencrypted</strong> binary slices paired with SHA-256 checksums.
          Encrypt sensitive files with AES-256-GCM before splitting.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleRunSplit}
            disabled={!selectedFile || exceedsMaxChunks || isSplitting || isZipping}
            className="flex-1 min-h-11 px-5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            {isSplitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Splitting &amp; Hashing…</span>
              </>
            ) : (
              <>
                <Scissors className="w-4 h-4" aria-hidden="true" />
                <span>Split File</span>
              </>
            )}
          </button>

          {isSplitting && (
            <button
              type="button"
              onClick={handleCancelSplit}
              className="min-h-11 px-4 rounded-xl bg-error/10 border border-error/25 text-error font-bold text-sm hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    ),
    output: (
      <div className="space-y-4 min-w-0 max-w-full" aria-live="polite">
        {isSplitting && splitProgress && (
          <div className="p-4 rounded-xl bg-elevated border border-border space-y-2 min-w-0">
            <p className="text-xs font-semibold text-text tabular-nums">
              {splitProgress.message} ({clampPercent(splitProgress.percent)}%)
            </p>
            <div className="w-full h-2 bg-border rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full"
                style={{ width: `${clampPercent(splitProgress.percent)}%` }}
              />
            </div>
            <p className="text-tiny text-text-muted tabular-nums">
              {formatBytes(splitProgress.completedBytes)} / {formatBytes(splitProgress.totalBytes)}
            </p>
          </div>
        )}

        {splitError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2 min-w-0"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words min-w-0">{splitError}</span>
          </div>
        )}

        {zipError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2 min-w-0"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words min-w-0">{zipError}</span>
          </div>
        )}

        {splitNotice && (
          <p
            role="status"
            className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs"
          >
            {splitNotice}
          </p>
        )}

        {isZipping && zipProgress && (
          <div className="p-4 rounded-xl bg-elevated border border-border space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text tabular-nums min-w-0 truncate">
                {zipProgress.message} ({clampPercent(zipProgress.percent)}%)
              </p>
              <button
                type="button"
                onClick={handleCancelZip}
                className="min-h-11 px-3 rounded-lg bg-error/10 border border-error/25 text-error text-xs font-bold shrink-0 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Cancel ZIP
              </button>
            </div>
            <div className="w-full h-2 bg-border rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full"
                style={{ width: `${clampPercent(zipProgress.percent)}%` }}
              />
            </div>
          </div>
        )}

        {splitResult ? (
          <div className="space-y-4 min-w-0 max-w-full">
            <div className="p-4 sm:p-5 rounded-2xl bg-success/10 border border-success/25 space-y-4 min-w-0">
              <div className="flex items-start gap-3 min-w-0">
                <CheckCircle2 className="w-6 h-6 text-success shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="font-bold text-text text-base break-all">
                    {splitResult.manifest.fileName}
                  </h2>
                  <p className="text-xs text-text-muted tabular-nums">
                    Manifest ready: {splitResult.manifestFileName}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums min-w-0">
                <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                  <dt className="text-text-muted uppercase font-bold">Total Size</dt>
                  <dd className="text-sm font-bold text-text mt-1">
                    {formatBytes(splitResult.manifest.totalSize)}
                  </dd>
                </div>
                <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                  <dt className="text-text-muted uppercase font-bold">Chunk Count</dt>
                  <dd className="text-sm font-bold text-text mt-1">
                    {splitResult.manifest.chunkCount} × {formatBytes(splitResult.manifest.chunkSize)}
                  </dd>
                </div>
                <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                  <dt className="text-text-muted uppercase font-bold">Schema</dt>
                  <dd className="text-sm font-bold text-text mt-1">kvsplit v{splitResult.manifest.v}</dd>
                </div>
              </dl>

              <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                <p className="text-tiny font-bold uppercase text-text-muted">Total SHA-256</p>
                <p className="font-mono text-xs text-text break-all mt-1">
                  {splitResult.manifest.totalSha256}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={handleDownloadManifest}
                  className="flex-1 min-h-11 px-4 rounded-xl bg-surface border border-border text-text font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <FileJson className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Download Manifest JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAllAsZip}
                  disabled={isZipping}
                  className="flex-1 min-h-11 px-4 rounded-xl bg-success text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  {isZipping ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      <span>Building ZIP…</span>
                    </>
                  ) : (
                    <>
                      <FileArchive className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Download All Parts + Manifest as ZIP</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="border border-border rounded-xl bg-surface overflow-hidden min-w-0">
              <div className="px-4 py-2.5 bg-elevated border-b border-border flex items-center justify-between gap-2 text-xs font-semibold text-text-muted tabular-nums">
                <span>Individual Parts ({splitResult.chunks.length})</span>
                <span>Click any part to save</span>
              </div>
              <ul className="max-h-72 overflow-y-auto divide-y divide-border/50">
                {visibleChunks.map((chunk) => (
                  <li
                    key={chunk.name}
                    className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-text truncate" title={chunk.name}>
                        {chunk.name}
                      </p>
                      <p className="text-tiny text-text-muted tabular-nums font-mono truncate" title={chunk.sha256}>
                        {formatBytes(chunk.size)} · sha256:{shortenHash(chunk.sha256)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadChunk(chunk.blob, chunk.name)}
                      aria-label={`Download ${chunk.name}`}
                      className="min-h-11 px-3 rounded-lg bg-elevated border border-border text-xs font-semibold text-text flex items-center gap-1.5 shrink-0 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </button>
                  </li>
                ))}
              </ul>
              {hiddenChunkCount > 0 && (
                <div className="p-2.5 bg-elevated border-t border-border">
                  <button
                    type="button"
                    onClick={() => setShowAllParts(true)}
                    className="w-full min-h-11 rounded-lg border border-border bg-surface text-xs font-semibold text-text hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Show remaining {hiddenChunkCount} part{hiddenChunkCount === 1 ? "" : "s"}
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : !isSplitting && !splitError ? (
          <div className="min-h-48 border border-dashed border-border rounded-2xl p-4 sm:p-6 flex items-center justify-center text-center text-sm text-text-muted">
            Select a file, choose a chunk size preset, and click Split File to generate SHA-256 verified parts and a manifest.
          </div>
        ) : null}
      </div>
    ),
  };

  const joinTabContent = {
    input: (
      <div className="space-y-4 min-w-0 max-w-full">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-text-2">1. Upload Manifest (.kvsplit.json)</h2>
            {manifest && (
              <button
                type="button"
                onClick={handleClearManifest}
                className="min-h-11 px-3 rounded-lg bg-error/10 text-error text-xs font-semibold hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Clear Manifest
              </button>
            )}
          </div>

          <DropZone
            onFilesSelected={handleSelectManifest}
            accept=".json,application/json"
            multiple={false}
            maxSize={MAX_MANIFEST_BYTES}
            title="Drop .kvsplit.json manifest"
            description="Validates schema v1, expected sizes, and SHA-256 hashes"
            icon={<FileJson className="w-8 h-8" aria-hidden="true" />}
          />

          {manifestError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-error/10 border border-error/25 text-error text-xs flex items-start gap-2 min-w-0"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words min-w-0">{manifestError}</span>
            </div>
          )}

          {manifest && (
            <div className="p-3.5 rounded-xl bg-elevated border border-border space-y-2 text-xs min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="font-mono font-bold text-text truncate" title={manifestFileName ?? undefined}>
                  {manifestFileName}
                </span>
                <span className="text-tiny font-bold uppercase text-success shrink-0">Valid v{manifest.v}</span>
              </div>
              <p className="text-text-muted break-all">
                Target: <strong className="font-mono text-text">{manifest.fileName}</strong>
              </p>
              <p className="text-text-muted tabular-nums">
                Expects <strong>{manifest.chunkCount}</strong> part
                {manifest.chunkCount === 1 ? "" : "s"} totaling <strong>{formatBytes(manifest.totalSize)}</strong>
              </p>
              <p className="text-tiny font-mono text-text-muted break-all">
                SHA-256: {manifest.totalSha256}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2 pt-2 border-t border-border/60">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-text-2">2. Upload Chunk Files (.partNNN)</h2>
            {joinParts.length > 0 && (
              <button
                type="button"
                onClick={handleClearJoinParts}
                className="min-h-11 px-3 rounded-lg bg-error/10 text-error text-xs font-semibold hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Clear Parts ({joinParts.length})
              </button>
            )}
          </div>

          <input
            ref={joinPartsInputRef}
            type="file"
            multiple
            className="hidden"
            aria-label="Select split chunk files"
            onChange={(e) => {
              if (e.target.files) handleAddJoinParts(e.target.files);
              e.target.value = "";
            }}
          />

          <DropZone
            onFilesSelected={handleAddJoinParts}
            accept="*"
            multiple
            title="Drop all split chunk files"
            description="Select multiple .partNNN files at once"
            icon={<Upload className="w-8 h-8" aria-hidden="true" />}
          />

          <button
            type="button"
            disabled={isJoining}
            onClick={() => joinPartsInputRef.current?.click()}
            className="w-full min-h-11 px-4 rounded-xl bg-surface border border-border text-sm font-semibold text-text flex items-center justify-center gap-2 hover:bg-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Add More Chunk Files</span>
          </button>

          {joinParts.length > 0 && (
            <div className="border border-border rounded-xl bg-surface overflow-hidden min-w-0">
              <div className="px-4 py-2 bg-elevated border-b border-border flex items-center justify-between text-xs font-semibold text-text-muted tabular-nums">
                <span>{joinParts.length} uploaded file{joinParts.length === 1 ? "" : "s"}</span>
                <span>{formatBytes(totalJoinPartBytes)}</span>
              </div>
              <ul className="max-h-56 overflow-y-auto divide-y divide-border/50">
                {joinParts.map((item) => (
                  <li
                    key={item.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-text truncate" title={item.file.name}>
                        {item.file.name}
                      </p>
                      <p className="text-tiny text-text-muted tabular-nums">{formatBytes(item.file.size)}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isJoining}
                      onClick={() => handleRemoveJoinPart(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="min-h-11 min-w-11 shrink-0 rounded-lg flex items-center justify-center text-text-muted hover:text-error disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    ),
    optionsPanel: (
      <div className="space-y-4 min-w-0 max-w-full">
        {joinDiagnostics && manifest ? (
          <div className="space-y-3 min-w-0">
            <h2 className="text-sm font-bold text-text-2">Live Chunk Status</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums min-w-0">
              <div className="p-2.5 rounded-xl bg-success/10 border border-success/25 min-w-0">
                <dt className="text-tiny uppercase font-bold text-success">Matched</dt>
                <dd className="text-sm font-bold text-text mt-0.5">
                  {joinDiagnostics.matched.length}/{manifest.chunkCount}
                </dd>
              </div>
              <div className="p-2.5 rounded-xl bg-warning/10 border border-warning/30 min-w-0">
                <dt className="text-tiny uppercase font-bold text-warning">Missing</dt>
                <dd className="text-sm font-bold text-text mt-0.5">{joinDiagnostics.missing.length}</dd>
              </div>
              <div className="p-2.5 rounded-xl bg-warning/10 border border-warning/30 min-w-0">
                <dt className="text-tiny uppercase font-bold text-warning">Extra</dt>
                <dd className="text-sm font-bold text-text mt-0.5">{joinDiagnostics.extra.length}</dd>
              </div>
              <div className="p-2.5 rounded-xl bg-error/10 border border-error/25 min-w-0">
                <dt className="text-tiny uppercase font-bold text-error">Conflicts</dt>
                <dd className="text-sm font-bold text-text mt-0.5">
                  {joinDiagnostics.duplicates.length + joinDiagnostics.sizeMismatched.length}
                </dd>
              </div>
            </dl>

            {joinDiagnostics.missing.length > 0 && (
              <div className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning min-w-0">
                <p className="font-bold">Missing ({joinDiagnostics.missing.length}):</p>
                <p className="font-mono break-all mt-1">
                  {joinDiagnostics.missing.slice(0, 8).join(", ")}
                  {joinDiagnostics.missing.length > 8
                    ? ` … (+${joinDiagnostics.missing.length - 8} more)`
                    : ""}
                </p>
              </div>
            )}

            {joinDiagnostics.extra.length > 0 && (
              <div className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning min-w-0">
                <p className="font-bold">Extra unexpected files ({joinDiagnostics.extra.length}):</p>
                <p className="font-mono break-all mt-1">
                  {joinDiagnostics.extra.slice(0, 8).join(", ")}
                  {joinDiagnostics.extra.length > 8
                    ? ` … (+${joinDiagnostics.extra.length - 8} more)`
                    : ""}
                </p>
              </div>
            )}

            {joinDiagnostics.duplicates.length > 0 && (
              <div className="p-3 rounded-xl bg-error/10 border border-error/25 text-xs text-error min-w-0">
                <p className="font-bold">Duplicate chunk filenames:</p>
                <p className="font-mono break-all mt-1">{joinDiagnostics.duplicates.join(", ")}</p>
              </div>
            )}

            {joinDiagnostics.sizeMismatched.length > 0 && (
              <div className="p-3 rounded-xl bg-error/10 border border-error/25 text-xs text-error min-w-0">
                <p className="font-bold">Size mismatch detected:</p>
                <ul className="font-mono mt-1 space-y-0.5 break-all">
                  {joinDiagnostics.sizeMismatched.slice(0, 6).map((item) => (
                    <li key={item.name}>
                      {item.name}: expected {formatBytes(item.expected)}, got {formatBytes(item.actual)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-text-muted">
            Upload a <code>.kvsplit.json</code> manifest first to see matched, missing, extra, and duplicate chunk detection live.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleRunJoin}
            disabled={!manifest || joinParts.length === 0 || isJoining}
            className="flex-1 min-h-11 px-5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            {isJoining ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Joining &amp; Verifying…</span>
              </>
            ) : (
              <>
                <GitMerge className="w-4 h-4" aria-hidden="true" />
                <span>Join &amp; Verify</span>
              </>
            )}
          </button>

          {isJoining && (
            <button
              type="button"
              onClick={handleCancelJoin}
              className="min-h-11 px-4 rounded-xl bg-error/10 border border-error/25 text-error font-bold text-sm hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    ),
    output: (
      <div className="space-y-4 min-w-0 max-w-full" aria-live="polite">
        {isJoining && joinProgress && (
          <div className="p-4 rounded-xl bg-elevated border border-border space-y-2 min-w-0">
            <p className="text-xs font-semibold text-text tabular-nums">
              {joinProgress.message} ({clampPercent(joinProgress.percent)}%)
            </p>
            <div className="w-full h-2 bg-border rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full"
                style={{ width: `${clampPercent(joinProgress.percent)}%` }}
              />
            </div>
            <p className="text-tiny text-text-muted tabular-nums">
              {formatBytes(joinProgress.completedBytes)} / {formatBytes(joinProgress.totalBytes)}
            </p>
          </div>
        )}

        {joinError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2 min-w-0"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words min-w-0">{joinError}</span>
          </div>
        )}

        {joinNotice && (
          <p
            role="status"
            className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs"
          >
            {joinNotice}
          </p>
        )}

        {joinResult ? (
          <div className="p-4 sm:p-5 rounded-2xl bg-success/10 border border-success/25 space-y-4 min-w-0">
            <div className="flex items-start gap-3 min-w-0">
              <CheckCircle2 className="w-6 h-6 text-success shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-bold text-text text-base break-all">{joinResult.fileName}</h2>
                <p className="text-xs text-text-muted tabular-nums">
                  Verified SHA-256 match · {formatBytes(joinResult.size)}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
              <p className="text-tiny font-bold uppercase text-text-muted">Verified Total SHA-256</p>
              <p className="font-mono text-xs text-text break-all mt-1">{joinResult.sha256}</p>
            </div>

            <button
              type="button"
              onClick={handleDownloadJoinedFile}
              className="w-full min-h-11 px-4 rounded-xl bg-success text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Download {joinResult.fileName}</span>
            </button>
          </div>
        ) : !isJoining && !joinError ? (
          <div className="min-h-48 border border-dashed border-border rounded-2xl p-4 sm:p-6 flex items-center justify-center text-center text-sm text-text-muted">
            Upload a .kvsplit.json manifest and all matching .partNNN files, then click Join &amp; Verify to reconstruct the original file.
          </div>
        ) : null}
      </div>
    ),
  };

  const activeContent = activeTab === "split" ? splitTabContent : joinTabContent;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <PrivacyBadge message="Browser-only splitting & joining — zero files leave your device" />

      <ToolWorkspace<ActiveTab>
        layout="split"
        tabs={{
          options: WORKSPACE_TABS,
          activeId: activeTab,
          onChange: handleTabChange,
        }}
        input={activeContent.input}
        optionsPanel={activeContent.optionsPanel}
        output={activeContent.output}
      />
    </div>
  );
}
