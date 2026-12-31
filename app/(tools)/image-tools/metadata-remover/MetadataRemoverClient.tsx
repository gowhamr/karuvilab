"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  ShieldCheck,
  Download,
  Trash2,
  X,
  RotateCw,
  AlertCircle,
  CheckCircle2,
  FolderArchive,
  Play,
  Square,
  Info,
  FileImage,
} from "lucide-react";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { DropZone } from "@/components/ui/DropZone";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { blobManager } from "@/src/lib/blob-manager";
import { workerManager } from "@/src/workers/manager";
import { cn } from "@/src/lib/utils";

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per image
const SUPPORTED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const SUPPORTED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type ItemStatus = "ready" | "processing" | "done" | "error" | "cancelled";
type DetectedImageFormat = "JPEG" | "PNG" | "WebP";

interface QueueItem {
  id: string;
  file: File;
  name: string;
  outputName: string;
  mimeType: string;
  previewUrl: string;
  originalBytes: number;
  status: ItemStatus;
  progress: number;
  progressMessage: string;
  strippedBlob: Blob | null;
  strippedBytes: number | null;
  savedBytes: number | null;
  savedPercent: number | null;
  detectedFormat: DetectedImageFormat | null;
  appliedPreserveColorProfile: boolean | null;
  error: string | null;
}

interface RejectedFileNotice {
  id: string;
  name: string;
  reason: string;
}

function getExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx === -1 || dotIdx === filename.length - 1) return "";
  return filename.slice(dotIdx + 1).toLowerCase();
}

function inferMimeType(file: File): string {
  const rawMime = file.type.trim().toLowerCase();
  if (rawMime === "image/jpg") return "image/jpeg";
  if (SUPPORTED_MIME_TYPES.has(rawMime)) return rawMime;

  const ext = getExtension(file.name);
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return rawMime || "application/octet-stream";
}

function detectOutputFormatAndMime(buffer: ArrayBuffer): {
  format: DetectedImageFormat | null;
  mime: string | null;
} {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return { format: "JPEG", mime: "image/jpeg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { format: "PNG", mime: "image/png" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { format: "WebP", mime: "image/webp" };
  }
  return { format: null, mime: null };
}

function formatReadableBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString("en-US")} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function formatExactBytes(bytes: number): string {
  return `${bytes.toLocaleString("en-US")} B`;
}

function isAbortLikeError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (typeof DOMException !== "undefined" && err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  if (err instanceof Error) {
    return err.name === "AbortError" || /abort|cancel/i.test(err.message);
  }
  return false;
}

function getUniqueZipEntryName(baseName: string, usedNames: Set<string>): string {
  if (!usedNames.has(baseName)) {
    usedNames.add(baseName);
    return baseName;
  }
  const dotIdx = baseName.lastIndexOf(".");
  const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
  const ext = dotIdx > 0 ? baseName.slice(dotIdx) : "";
  let counter = 2;
  let candidate = `${stem} (${counter})${ext}`;
  while (usedNames.has(candidate)) {
    counter += 1;
    candidate = `${stem} (${counter})${ext}`;
  }
  usedNames.add(candidate);
  return candidate;
}

function getStatusBadgeVariant(
  status: ItemStatus
): "neutral" | "primary" | "success" | "danger" | "warning" {
  switch (status) {
    case "processing":
      return "primary";
    case "done":
      return "success";
    case "error":
      return "danger";
    case "cancelled":
      return "warning";
    case "ready":
    default:
      return "neutral";
  }
}

function getStatusLabel(status: ItemStatus): string {
  switch (status) {
    case "processing":
      return "Stripping";
    case "done":
      return "Stripped";
    case "error":
      return "Error";
    case "cancelled":
      return "Cancelled";
    case "ready":
    default:
      return "Ready";
  }
}

function validateDroppedFile(file: File): string | null {
  if (file.size === 0) {
    return "Empty file (0 bytes) cannot be processed.";
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `Exceeds the 50 MB per-image limit (${formatReadableBytes(file.size)}).`;
  }
  const rawMime = file.type.trim().toLowerCase();
  const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const ext = getExtension(file.name);

  if (normalizedMime !== "" && !SUPPORTED_MIME_TYPES.has(normalizedMime)) {
    return `Unsupported format (${normalizedMime}). Only JPEG, PNG, and WebP are supported.`;
  }
  if (normalizedMime === "" && ext !== "" && !SUPPORTED_EXTENSIONS.has(ext)) {
    return `Unsupported file extension (.${ext}). Only JPEG, PNG, and WebP are supported.`;
  }
  return null;
}

export default function MetadataRemoverClient() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [preserveColorProfile, setPreserveColorProfile] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<number>(0);
  const [rejectedNotices, setRejectedNotices] = useState<RejectedFileNotice[]>([]);
  const [zipError, setZipError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");

  const { createUrl, revokeUrl } = useObjectUrlManager({ autoRevoke: true });

  const idCounterRef = useRef<number>(1);
  const isMountedRef = useRef<boolean>(true);
  const stripAbortRef = useRef<AbortController | null>(null);
  const zipAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stripAbortRef.current?.abort();
      stripAbortRef.current = null;
      zipAbortRef.current?.abort();
      zipAbortRef.current = null;
    };
  }, []);

  const announce = useCallback((message: string) => {
    if (isMountedRef.current) {
      setLiveAnnouncement(message);
    }
  }, []);

  const handleFilesSelected = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      setZipError(null);

      const newItems: QueueItem[] = [];
      const newRejections: RejectedFileNotice[] = [];

      for (const file of files) {
        const validationError = validateDroppedFile(file);
        const itemId = `img-${idCounterRef.current++}`;
        if (validationError) {
          newRejections.push({
            id: itemId,
            name: file.name,
            reason: validationError,
          });
          continue;
        }
        const previewUrl = createUrl(file);
        newItems.push({
          id: itemId,
          file,
          name: file.name,
          outputName: `stripped-${file.name}`,
          mimeType: inferMimeType(file),
          previewUrl,
          originalBytes: file.size,
          status: "ready",
          progress: 0,
          progressMessage: "Ready to strip",
          strippedBlob: null,
          strippedBytes: null,
          savedBytes: null,
          savedPercent: null,
          detectedFormat: null,
          appliedPreserveColorProfile: null,
          error: null,
        });
      }

      if (newRejections.length > 0) {
        setRejectedNotices((prev) => [...newRejections, ...prev].slice(0, 8));
      } else {
        setRejectedNotices([]);
      }

      if (newItems.length > 0) {
        setItems((prev) => [...prev, ...newItems]);
        announce(
          newRejections.length > 0
            ? `Added ${newItems.length} image${newItems.length === 1 ? "" : "s"}. Rejected ${newRejections.length} unsupported or oversized file${newRejections.length === 1 ? "" : "s"}.`
            : `Added ${newItems.length} image${newItems.length === 1 ? "" : "s"} to queue.`
        );
      } else if (newRejections.length > 0) {
        announce(
          `Rejected ${newRejections.length} file${newRejections.length === 1 ? "" : "s"}.`
        );
      }
    },
    [createUrl, announce]
  );

  const itemsNeedingProcess = useMemo(
    () =>
      items.filter(
        (item) =>
          item.status === "ready" ||
          item.status === "cancelled" ||
          item.status === "error" ||
          (item.status === "done" &&
            item.appliedPreserveColorProfile !== preserveColorProfile)
      ),
    [items, preserveColorProfile]
  );

  const doneItems = useMemo(
    () => items.filter((item) => item.status === "done" && item.strippedBlob !== null),
    [items]
  );

  const totals = useMemo(() => {
    let original = 0;
    let stripped = 0;
    for (const item of doneItems) {
      original += item.originalBytes;
      stripped += item.strippedBytes ?? item.originalBytes;
    }
    const saved = Math.max(0, original - stripped);
    const percent = original > 0 ? (saved / original) * 100 : 0;
    return { original, stripped, saved, percent };
  }, [doneItems]);

  const handleStripAll = useCallback(async () => {
    if (isProcessing || isZipping) return;
    const targets = items.filter(
      (item) =>
        item.status === "ready" ||
        item.status === "cancelled" ||
        item.status === "error" ||
        (item.status === "done" &&
          item.appliedPreserveColorProfile !== preserveColorProfile)
    );
    if (targets.length === 0) return;

    const controller = new AbortController();
    stripAbortRef.current = controller;
    setZipError(null);
    setIsProcessing(true);

    const targetIds = new Set(targets.map((t) => t.id));
    setItems((prev) =>
      prev.map((item) =>
        targetIds.has(item.id)
          ? {
              ...item,
              status: "ready",
              progress: 0,
              progressMessage: "Queued...",
              error: null,
            }
          : item
      )
    );

    announce(
      `Stripping metadata from ${targets.length} image${targets.length === 1 ? "" : "s"}.`
    );

    let completedCount = 0;
    let errorCount = 0;
    let cancelled = false;

    for (const target of targets) {
      if (controller.signal.aborted || !isMountedRef.current) {
        cancelled = true;
        break;
      }

      setItems((prev) =>
        prev.map((item) =>
          item.id === target.id
            ? {
                ...item,
                status: "processing",
                progress: 10,
                progressMessage: "Reading image bytes...",
                error: null,
              }
            : item
        )
      );

      try {
        const buffer = await target.file.arrayBuffer();
        if (controller.signal.aborted || !isMountedRef.current) {
          cancelled = true;
          setItems((prev) =>
            prev.map((item) =>
              item.id === target.id
                ? {
                    ...item,
                    status: "cancelled",
                    progress: 0,
                    progressMessage: "Cancelled",
                  }
                : item
            )
          );
          break;
        }

        const strippedBuffer = await workerManager.removeImageMetadata(
          buffer,
          target.mimeType,
          (progress) => {
            if (!isMountedRef.current || controller.signal.aborted) return;
            const pct = Math.max(0, Math.min(100, Math.round(progress.percent)));
            setItems((prev) =>
              prev.map((item) =>
                item.id === target.id && item.status === "processing"
                  ? {
                      ...item,
                      progress: pct,
                      progressMessage: progress.message ?? "Processing...",
                    }
                  : item
              )
            );
          },
          controller.signal,
          preserveColorProfile
        );

        if (controller.signal.aborted || !isMountedRef.current) {
          cancelled = true;
          setItems((prev) =>
            prev.map((item) =>
              item.id === target.id
                ? {
                    ...item,
                    status: "cancelled",
                    progress: 0,
                    progressMessage: "Cancelled",
                  }
                : item
            )
          );
          break;
        }

        const detected = detectOutputFormatAndMime(strippedBuffer);
        const outputMime = detected.mime ?? target.mimeType;
        const strippedBlob = new Blob([strippedBuffer], { type: outputMime });
        const strippedBytes = strippedBuffer.byteLength;
        const savedBytes = target.originalBytes - strippedBytes;
        const savedPercent =
          target.originalBytes > 0 ? (savedBytes / target.originalBytes) * 100 : 0;

        completedCount += 1;
        setItems((prev) =>
          prev.map((item) =>
            item.id === target.id
              ? {
                  ...item,
                  status: "done",
                  progress: 100,
                  progressMessage:
                    savedBytes > 0
                      ? `Removed ${formatExactBytes(savedBytes)}`
                      : "No removable metadata found",
                  strippedBlob,
                  strippedBytes,
                  savedBytes,
                  savedPercent,
                  detectedFormat: detected.format,
                  appliedPreserveColorProfile: preserveColorProfile,
                  error: null,
                }
              : item
          )
        );
      } catch (err: unknown) {
        if (isAbortLikeError(err, controller.signal)) {
          cancelled = true;
          if (isMountedRef.current) {
            setItems((prev) =>
              prev.map((item) =>
                item.id === target.id
                  ? {
                      ...item,
                      status: "cancelled",
                      progress: 0,
                      progressMessage: "Cancelled",
                    }
                  : item
              )
            );
          }
          break;
        }

        errorCount += 1;
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Failed to parse or strip image metadata.";
        if (isMountedRef.current) {
          setItems((prev) =>
            prev.map((item) =>
              item.id === target.id
                ? {
                    ...item,
                    status: "error",
                    progress: 0,
                    progressMessage: "Failed",
                    strippedBlob: null,
                    strippedBytes: null,
                    savedBytes: null,
                    savedPercent: null,
                    appliedPreserveColorProfile: null,
                    error: message,
                  }
                : item
            )
          );
        }
      }
    }

    if (stripAbortRef.current === controller) {
      stripAbortRef.current = null;
      if (isMountedRef.current) {
        setIsProcessing(false);
        if (cancelled) {
          announce("Metadata stripping cancelled.");
        } else {
          announce(
            errorCount > 0
              ? `Finished: ${completedCount} stripped, ${errorCount} failed.`
              : `Finished stripping metadata from ${completedCount} image${completedCount === 1 ? "" : "s"}.`
          );
        }
      }
    }
  }, [isProcessing, isZipping, items, preserveColorProfile, announce]);

  const handleCancelProcessing = useCallback(() => {
    stripAbortRef.current?.abort();
  }, []);

  const handleCancelZip = useCallback(() => {
    zipAbortRef.current?.abort();
  }, []);

  const handleDownloadOne = useCallback(
    (item: QueueItem) => {
      if (!item.strippedBlob) return;
      blobManager.download(item.strippedBlob, item.outputName);
      announce(`Downloaded ${item.outputName}.`);
    },
    [announce]
  );

  const handleDownloadAllZip = useCallback(async () => {
    if (isProcessing || isZipping || doneItems.length < 2) return;

    const controller = new AbortController();
    zipAbortRef.current = controller;
    setIsZipping(true);
    setZipProgress(5);
    setZipError(null);
    announce(`Packing ${doneItems.length} stripped images into a ZIP archive.`);

    try {
      const filesMap: Record<string, Uint8Array> = {};
      const usedNames = new Set<string>();

      for (const item of doneItems) {
        if (controller.signal.aborted || !isMountedRef.current) {
          return;
        }
        if (!item.strippedBlob) continue;
        // Read a fresh ArrayBuffer copy so worker transfer does not detach any stored reference.
        const buf = await item.strippedBlob.arrayBuffer();
        const uniqueName = getUniqueZipEntryName(item.outputName, usedNames);
        filesMap[uniqueName] = new Uint8Array(buf);
      }

      if (controller.signal.aborted || !isMountedRef.current) return;

      const zipped = await workerManager.runZip(
        filesMap,
        (progress) => {
          if (!isMountedRef.current || controller.signal.aborted) return;
          setZipProgress(Math.max(0, Math.min(100, Math.round(progress.percent))));
        },
        controller.signal,
        { level: 0 }
      );

      if (controller.signal.aborted || !isMountedRef.current || zipAbortRef.current !== controller) return;

      const zipBytes = new Uint8Array(zipped.byteLength);
      zipBytes.set(zipped);
      const zipBlob = new Blob([zipBytes], { type: "application/zip" });
      blobManager.download(zipBlob, "stripped-images.zip");
      announce("Downloaded stripped-images.zip.");
    } catch (err: unknown) {
      if (zipAbortRef.current !== controller) return;
      if (isAbortLikeError(err, controller.signal)) {
        announce("ZIP archive creation cancelled.");
      } else if (isMountedRef.current) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Failed to create ZIP archive.";
        setZipError(message);
        announce(`ZIP error: ${message}`);
      }
    } finally {
      if (zipAbortRef.current === controller) {
        zipAbortRef.current = null;
        if (isMountedRef.current) {
          setIsZipping(false);
          setZipProgress(0);
        }
      }
    }
  }, [isProcessing, isZipping, doneItems, announce]);

  const handleRemoveItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((item) => item.id === id);
        if (!target || target.status === "processing") return prev;
        revokeUrl(target.previewUrl);
        return prev.filter((item) => item.id !== id);
      });
    },
    [revokeUrl]
  );

  const handleClearAll = useCallback(() => {
    stripAbortRef.current?.abort();
    stripAbortRef.current = null;
    zipAbortRef.current?.abort();
    zipAbortRef.current = null;

    setItems((prev) => {
      for (const item of prev) {
        revokeUrl(item.previewUrl);
      }
      return [];
    });
    setRejectedNotices([]);
    setZipError(null);
    setIsProcessing(false);
    setIsZipping(false);
    setZipProgress(0);
    announce("Cleared all queued images and revoked preview URLs.");
  }, [revokeUrl, announce]);

  const hasStaleSettings = useMemo(
    () =>
      items.some(
        (item) =>
          item.status === "done" &&
          item.appliedPreserveColorProfile !== preserveColorProfile
      ),
    [items, preserveColorProfile]
  );

  const stripButtonLabel = useMemo(() => {
    if (itemsNeedingProcess.length === 0) return "Strip Metadata";
    if (hasStaleSettings && itemsNeedingProcess.every((i) => i.status === "done")) {
      return `Re-strip Metadata (${itemsNeedingProcess.length})`;
    }
    return `Strip Metadata (${itemsNeedingProcess.length})`;
  }, [itemsNeedingProcess, hasStaleSettings]);

  const inputPanel = (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-text">
            Upload Images
          </h2>
          <p className="text-xs sm:text-sm text-text-3">
            JPEG, PNG, or WebP — up to 50 MB per file. Multiple files supported.
          </p>
        </div>
        <PrivacyBadge message="Zero uploads · Web Worker" />
      </div>

      <DropZone
        onFilesSelected={handleFilesSelected}
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        multiple
        title="Drop JPEG, PNG, or WebP images"
        description="or click to choose files (max 50 MB each)"
        className="p-6 sm:p-10"
        icon={<FileImage className="w-7 h-7 sm:w-8 sm:h-8" />}
      />

      {rejectedNotices.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger/10 p-3.5 sm:p-4 space-y-2 min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-danger-text min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Skipped unsupported or oversized files</span>
            </div>
            <button
              type="button"
              onClick={() => setRejectedNotices([])}
              aria-label="Dismiss skipped file notice"
              className="min-h-11 min-w-11 -m-2 inline-flex items-center justify-center rounded-btn text-danger-text hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-1 text-xs text-danger-text break-words">
            {rejectedNotices.map((notice) => (
              <li key={notice.id}>
                <span className="font-semibold">{notice.name}:</span>{" "}
                {notice.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  const optionsPanel = (
    <div className="space-y-4 min-w-0">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-accent-text shrink-0" aria-hidden="true" />
        <h2 className="text-base sm:text-lg font-bold text-text">
          Stripping Options
        </h2>
      </div>

      <label
        htmlFor="preserve-color-profile"
        className={cn(
          "flex items-start gap-3 p-3.5 sm:p-4 rounded-2xl border border-border bg-bg cursor-pointer min-h-11",
          "hover:border-border-strong transition-colors",
          "focus-within:ring-2 focus-within:ring-border-focus focus-within:ring-offset-2 focus-within:ring-offset-surface"
        )}
      >
        <input
          id="preserve-color-profile"
          type="checkbox"
          checked={preserveColorProfile}
          disabled={isProcessing}
          onChange={(e) => setPreserveColorProfile(e.target.checked)}
          className="mt-1 h-5 w-5 shrink-0 accent-primary rounded cursor-pointer focus-visible:outline-none"
        />
        <span className="space-y-1 min-w-0">
          <span className="block text-sm font-semibold text-text">
            Preserve Color Profile (ICC / sRGB / gAMA / cHRM)
          </span>
          <span className="block text-xs text-text-2 leading-relaxed">
            Recommended ON so wide-gamut Display P3 and calibrated photos retain accurate colors.
            Turn OFF to strip JPEG <code>APP2 ICC_PROFILE</code>, PNG{" "}
            <code>iCCP</code>/<code>sRGB</code>/<code>gAMA</code>/<code>cHRM</code>, and WebP{" "}
            <code>ICCP</code> chunks as well (clearing the WebP <code>VP8X</code> ICC flag).
          </span>
        </span>
      </label>

      {hasStaleSettings && !isProcessing && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning-text"
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Color profile setting changed after stripping. Click{" "}
            <strong>{stripButtonLabel}</strong> to re-process completed images from the originals.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5 pt-1">
        {isProcessing ? (
          <Button
            variant="danger"
            size="sm"
            onClick={handleCancelProcessing}
            className="flex-1 sm:flex-none"
          >
            <Square className="w-4 h-4" aria-hidden="true" />
            <span>Cancel</span>
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            onClick={handleStripAll}
            disabled={itemsNeedingProcess.length === 0 || isZipping}
            className="flex-1 sm:flex-none"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>{stripButtonLabel}</span>
          </Button>
        )}

        <Button
          variant="secondary"
          size="sm"
          onClick={handleClearAll}
          disabled={items.length === 0}
          className="flex-1 sm:flex-none"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          <span>Clear All</span>
        </Button>
      </div>

      <div className="rounded-2xl border border-warning/30 bg-warning/10 p-3.5 sm:p-4 flex items-start gap-2.5 text-xs text-warning-text leading-relaxed">
        <RotateCw className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Lossless &amp; Orientation Note:</strong> Pixel data is never re-encoded, so image
          quality stays byte-for-byte identical. Because <strong>EXIF Orientation</strong> tags are
          removed along with EXIF, rotated smartphone photos may display sideways and need rotating
          before sharing if they relied on that flag.
        </p>
      </div>
    </div>
  );

  const outputPanel = (
    <div className="space-y-4 min-w-0 flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-text">
            Queue &amp; Results ({items.length})
          </h2>
          <p className="text-xs sm:text-sm text-text-3">
            Output filenames use the <code>stripped-</code> prefix.
          </p>
        </div>

        {doneItems.length >= 2 && (
          <div className="flex items-center gap-2">
            {isZipping ? (
              <Button
                variant="danger"
                size="sm"
                onClick={handleCancelZip}
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Cancel ZIP ({zipProgress}%)</span>
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDownloadAllZip}
                disabled={isProcessing}
              >
                <FolderArchive className="w-4 h-4" aria-hidden="true" />
                <span>Download All (ZIP)</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {zipError && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger-text flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="break-words">{zipError}</span>
        </div>
      )}

      {doneItems.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 min-w-0">
          <div className="rounded-2xl border border-border bg-bg p-3 min-w-0">
            <p className="text-xs text-text-3">Original Total</p>
            <p className="text-sm font-bold text-text tabular-nums">
              {formatReadableBytes(totals.original)}
            </p>
            <p className="text-xs text-text-3 tabular-nums">
              {formatExactBytes(totals.original)}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-bg p-3 min-w-0">
            <p className="text-xs text-text-3">Stripped Total</p>
            <p className="text-sm font-bold text-text tabular-nums">
              {formatReadableBytes(totals.stripped)}
            </p>
            <p className="text-xs text-text-3 tabular-nums">
              {formatExactBytes(totals.stripped)}
            </p>
          </div>
          <div className="rounded-2xl border border-success/25 bg-success/10 p-3 min-w-0">
            <p className="text-xs text-success">Metadata Removed</p>
            <p className="text-sm font-bold text-success tabular-nums">
              {formatReadableBytes(totals.saved)} ({totals.percent.toFixed(1)}%)
            </p>
            <p className="text-xs text-success tabular-nums">
              {formatExactBytes(totals.saved)}
            </p>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex-1 min-h-48 rounded-2xl border border-dashed border-border bg-bg flex flex-col items-center justify-center p-6 text-center space-y-2">
          <FileImage className="w-8 h-8 text-text-3" aria-hidden="true" />
          <p className="text-sm font-semibold text-text-2">No images queued yet</p>
          <p className="text-xs text-text-3 max-w-xs">
            Drop one or more JPEG, PNG, or WebP files to inspect queue sizes and strip embedded
            metadata locally.
          </p>
        </div>
      ) : (
        <ul className="space-y-3 min-w-0" aria-label="Image metadata stripping queue">
          {items.map((item) => {
            const isStale =
              item.status === "done" &&
              item.appliedPreserveColorProfile !== preserveColorProfile;

            return (
              <li
                key={item.id}
                className="rounded-2xl border border-border bg-bg p-3.5 sm:p-4 space-y-3 min-w-0"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <img
                    src={item.previewUrl}
                    alt=""
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shrink-0 border border-border bg-surface"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <p className="text-sm font-semibold text-text break-all min-w-0">
                        {item.name}
                      </p>
                      {item.detectedFormat && (
                        <Badge variant="secondary" size="sm">
                          {item.detectedFormat}
                        </Badge>
                      )}
                      <Badge variant={getStatusBadgeVariant(item.status)} size="sm">
                        {getStatusLabel(item.status)}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-2 tabular-nums">
                      <span>
                        Original: {formatReadableBytes(item.originalBytes)} (
                        {formatExactBytes(item.originalBytes)})
                      </span>
                      {item.status === "done" && item.strippedBytes !== null && (
                        <span>
                          Stripped: {formatReadableBytes(item.strippedBytes)} (
                          {formatExactBytes(item.strippedBytes)})
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveItem(item.id)}
                    disabled={item.status === "processing"}
                    aria-label={`Remove ${item.name}`}
                    className="min-h-11 min-w-11 -m-1.5 inline-flex items-center justify-center rounded-btn text-text-3 hover:text-text hover:bg-surface-elevated disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {item.status === "processing" && (
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs text-text-2">
                      <span className="truncate">{item.progressMessage}</span>
                      <span className="tabular-nums font-semibold shrink-0">
                        {item.progress}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`Stripping progress for ${item.name}`}
                      aria-valuenow={item.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 w-full rounded-full bg-surface-elevated overflow-hidden"
                    >
                      <div
                        className="h-full w-full bg-primary origin-left transition-transform duration-150"
                        style={{ transform: `scaleX(${item.progress / 100})` }}
                      />
                    </div>
                  </div>
                )}

                {item.status === "done" &&
                  item.savedBytes !== null &&
                  item.savedPercent !== null && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-border min-w-0">
                      <div className="flex items-start gap-2 text-xs min-w-0">
                        <CheckCircle2
                          className="w-4 h-4 text-success shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-text font-medium tabular-nums">
                            {item.savedBytes > 0
                              ? `Saved ${formatExactBytes(item.savedBytes)} (${item.savedPercent.toFixed(1)}%)`
                              : "Saved 0 B (0.0%) — no removable metadata found"}
                          </p>
                          <p className="text-text-3">
                            Color profile:{" "}
                            {item.appliedPreserveColorProfile
                              ? "Preserved if present"
                              : "Stripped if present"}
                            {isStale ? " · Out of date with current toggle" : ""}
                          </p>
                        </div>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDownloadOne(item)}
                        className="shrink-0 w-full sm:w-auto"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Download</span>
                      </Button>
                    </div>
                  )}

                {item.status === "error" && item.error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-danger/30 bg-danger/10 p-2.5 text-xs text-danger-text flex items-start gap-2 min-w-0"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="break-words">{item.error}</span>
                  </div>
                )}

                {item.status === "cancelled" && (
                  <p className="text-xs text-warning-text">
                    Cancelled before completion. Click Strip Metadata to run again.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const infoPanel = (
    <div className="rounded-2xl sm:rounded-4xl border border-border bg-surface p-3.5 sm:p-6 space-y-4 min-w-0">
      <h2 className="text-base sm:text-lg font-bold text-text">
        Exact Per-Format Behavior
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 min-w-0">
        <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-4 space-y-2 min-w-0">
          <Badge variant="primary" size="sm">JPEG</Badge>
          <p className="text-xs text-text-2 leading-relaxed">
            <strong>Keeps:</strong> <code>APP0</code> (JFIF), <code>APP14</code> (Adobe), optional{" "}
            <code>APP2 ICC_PROFILE</code>, and compressed pixel scan data verbatim.
          </p>
          <p className="text-xs text-text-2 leading-relaxed">
            <strong>Strips:</strong> <code>APP1</code> (EXIF/GPS/XMP),{" "}
            <code>APP3–APP13</code> (incl. IPTC), <code>APP15</code>, non-ICC <code>APP2</code>,{" "}
            <code>COM</code>, and trailing bytes after <code>EOI</code>.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-4 space-y-2 min-w-0">
          <Badge variant="primary" size="sm">PNG</Badge>
          <p className="text-xs text-text-2 leading-relaxed">
            <strong>Keeps:</strong> Critical chunks (<code>IHDR</code>, <code>PLTE</code>,{" "}
            <code>IDAT</code>, <code>IEND</code>), <code>tRNS</code>, <code>pHYs</code>,{" "}
            <code>acTL</code>, <code>fcTL</code>, <code>fdAT</code>, and optional color chunks (
            <code>iCCP</code>, <code>sRGB</code>, <code>gAMA</code>, <code>cHRM</code>).
          </p>
          <p className="text-xs text-text-2 leading-relaxed">
            <strong>Strips:</strong> <code>tEXt</code>, <code>iTXt</code>, <code>zTXt</code>,{" "}
            <code>eXIf</code>, <code>tIME</code>, unallowlisted ancillary chunks, and trailing data
            after <code>IEND</code>.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-4 space-y-2 min-w-0">
          <Badge variant="primary" size="sm">WebP</Badge>
          <p className="text-xs text-text-2 leading-relaxed">
            <strong>Keeps:</strong> Image bitstream chunks, animation chunks, and optional{" "}
            <code>ICCP</code> profile.
          </p>
          <p className="text-xs text-text-2 leading-relaxed">
            <strong>Strips:</strong> <code>EXIF</code>, <code>XMP </code>, and optional{" "}
            <code>ICCP</code>; clears the matching <code>VP8X</code> header flags and updates the
            RIFF file size.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-full">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      <ToolWorkspace
        layout="split"
        input={inputPanel}
        optionsPanel={optionsPanel}
        output={outputPanel}
        infoPanel={infoPanel}
      />
    </div>
  );
}
