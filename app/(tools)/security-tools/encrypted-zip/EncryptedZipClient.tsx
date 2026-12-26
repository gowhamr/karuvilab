"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  FileArchive,
  FolderPlus,
  FolderOpen,
  Lock,
  Unlock,
  Download,
  Trash2,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { blobManager } from "@/src/lib/blob-manager";
import {
  sanitizeArchivePath,
  DEFAULT_ARCHIVE_LIMITS,
  type ZipInspectResult,
  type ZipExtractResult,
  type ZipEntryInfo,
} from "@/src/lib/archive-security";
import {
  KVENC_DEFAULT_ITERATIONS,
  KVENC_DEFAULT_MAX_FILE_BYTES,
  type KvencEncryptResult,
  type KvencDecryptResult,
} from "@/src/lib/crypto-envelope";
import { logger } from "@/src/lib/logger";

type ToolTab = "create" | "open";
type CompressionLevel = 0 | 1 | 6 | 9;

interface QueuedFile {
  id: string;
  file: File;
  archivePath: string;
  wasRenamed: boolean;
}

interface ProgressState {
  percent: number;
  message: string;
}

interface CreatedBundleResult {
  blob: Blob;
  outputFileName: string;
  innerZipName: string;
  originalBytes: number;
  zipBytes: number;
  encryptedBytes: number;
  fileCount: number;
  level: CompressionLevel;
  chunks: number;
  iterations: number;
}

interface OpenedBundleState {
  zipBlob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  chunks: number;
  iterations: number;
  isValidZip: boolean;
  nonZipReason?: string;
}

const MAX_CREATE_ENTRIES = 500;
const MAX_CREATE_TOTAL_BYTES = 100 * 1024 * 1024; // 100 MB memory-safe cap

const COMPRESSION_PRESETS: ReadonlyArray<{
  level: CompressionLevel;
  label: string;
  detail: string;
}> = [
  { level: 0, label: "0 · STORE", detail: "No compression — fastest for PDF, JPEG, MP4" },
  { level: 1, label: "1 · Fast", detail: "Quick DEFLATE pass with light reduction" },
  { level: 6, label: "6 · Balanced", detail: "Default DEFLATE ratio and speed balance" },
  { level: 9, label: "9 · Maximum", detail: "Slowest — smallest for text, logs, and code" },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

function makeUniquePath(
  basePath: string,
  existing: Set<string>
): { path: string; renamed: boolean } {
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

function normalizeInnerZipName(rawName: string): string {
  const cleaned = rawName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/]/g, "-")
    .trim();
  const stripped = cleaned
    .replace(/\.zip\.kvenc$/i, "")
    .replace(/\.kvenc$/i, "")
    .replace(/\.zip$/i, "")
    .trim();
  const base = (stripped || "bundle").slice(0, 120);
  return `${base}.zip`;
}

function isSelectableEntry(entry: ZipEntryInfo): boolean {
  return (
    !entry.isDirectory &&
    entry.isSafe &&
    !entry.isEncrypted &&
    !entry.isSymlink &&
    !entry.isDuplicate
  );
}

function getDownloadBasename(archivePath: string): string {
  const parts = archivePath.replace(/\\/g, "/").split("/");
  const base = parts[parts.length - 1]?.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return base && base !== "." && base !== ".." ? base : "extracted.bin";
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof Error) {
    return err.name === "AbortError" || err.message === "Task cancelled";
  }
  return false;
}

export default function EncryptedZipClient() {
  const [activeTab, setActiveTab] = useState<ToolTab>("create");

  // Create state
  const [entries, setEntries] = useState<QueuedFile[]>([]);
  const [archiveBaseName, setArchiveBaseName] = useState("secure-bundle");
  const [level, setLevel] = useState<CompressionLevel>(6);
  const [createPassword, setCreatePassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [createNotice, setCreateNotice] = useState<string | null>(null);
  const [createResult, setCreateResult] = useState<CreatedBundleResult | null>(null);

  // Open state
  const [openFile, setOpenFile] = useState<File | null>(null);
  const [openPassword, setOpenPassword] = useState("");
  const [openedBundle, setOpenedBundle] = useState<OpenedBundleState | null>(null);
  const [inspectResult, setInspectResult] = useState<ZipInspectResult | null>(null);
  const [extractResult, setExtractResult] = useState<ZipExtractResult | null>(null);
  const [extractingPath, setExtractingPath] = useState<string | null>(null);

  // Shared async state
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const entriesRef = useRef<QueuedFile[]>([]);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const input = folderInputRef.current;
    if (input) {
      input.setAttribute("webkitdirectory", "");
      input.setAttribute("directory", "");
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const totalOriginalBytes = useMemo(
    () => entries.reduce((sum, item) => sum + item.file.size, 0),
    [entries]
  );

  const safeEntries = useMemo(
    () => (inspectResult ? inspectResult.entries.filter(isSelectableEntry) : []),
    [inspectResult]
  );

  const passwordsMismatch =
    confirmPassword.length > 0 && createPassword !== confirmPassword;

  const cancelOperation = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsProcessing(false);
    setExtractingPath(null);
    setProgress(null);
    setError("Operation cancelled.");
  }, []);

  const switchTab = useCallback((next: ToolTab) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setActiveTab(next);
    setIsProcessing(false);
    setExtractingPath(null);
    setProgress(null);
    setError(null);
  }, []);

  const addFiles = useCallback((incoming: FileList | File[]) => {
    const incomingArr = Array.from(incoming);
    if (incomingArr.length === 0) return;

    setError(null);
    setCreateResult(null);

    const prev = entriesRef.current;
    const usedPaths = new Set(prev.map((e) => e.archivePath));
    let runningBytes = prev.reduce((sum, e) => sum + e.file.size, 0);
    const added: QueuedFile[] = [];
    let skippedCountLimit = 0;
    let skippedByteLimit = 0;
    let renamedCount = 0;
    let skippedUnsafe = 0;

    for (const file of incomingArr) {
      if (prev.length + added.length >= MAX_CREATE_ENTRIES) {
        skippedCountLimit++;
        continue;
      }
      if (runningBytes + file.size > MAX_CREATE_TOTAL_BYTES) {
        skippedByteLimit++;
        continue;
      }

      const relPath =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
        file.name;
      const sanitized = sanitizeArchivePath(relPath);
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

    const next = [...prev, ...added];
    entriesRef.current = next;
    setEntries(next);

    const notices: string[] = [];
    if (renamedCount > 0) {
      notices.push(`${renamedCount} duplicate path(s) were renamed automatically.`);
    }
    if (skippedUnsafe > 0) {
      notices.push(`${skippedUnsafe} file(s) with unsafe relative paths were skipped.`);
    }
    if (skippedCountLimit > 0) {
      notices.push(
        `${skippedCountLimit} file(s) exceeded the ${MAX_CREATE_ENTRIES}-entry limit.`
      );
    }
    if (skippedByteLimit > 0) {
      notices.push(
        `${skippedByteLimit} file(s) exceeded the ${formatBytes(MAX_CREATE_TOTAL_BYTES)} total input limit.`
      );
    }
    setCreateNotice(notices.length > 0 ? notices.join(" ") : null);
  }, []);

  const removeEntry = useCallback((id: string) => {
    const next = entriesRef.current.filter((e) => e.id !== id);
    entriesRef.current = next;
    setEntries(next);
    setCreateResult(null);
  }, []);

  const clearCreateAll = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    entriesRef.current = [];
    setEntries([]);
    setCreateResult(null);
    setCreateNotice(null);
    setCreatePassword("");
    setConfirmPassword("");
    setIsProcessing(false);
    setProgress(null);
    setError(null);
  }, []);

  const handleCreateBundle = useCallback(async () => {
    if (entriesRef.current.length === 0) {
      setError("Add at least one file or folder before creating an encrypted bundle.");
      return;
    }
    if (!createPassword) {
      setError("Enter a passphrase to encrypt the bundle.");
      return;
    }
    if (createPassword !== confirmPassword) {
      setError("Passphrases do not match.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setCreateResult(null);
    setProgress({ percent: 2, message: "Reading files for packaging…" });

    try {
      const queued = entriesRef.current;
      const zipInput: Record<string, Uint8Array> = {};
      let stagedBytes = 0;

      for (let i = 0; i < queued.length; i++) {
        if (controller.signal.aborted) {
          throw new DOMException("Operation aborted", "AbortError");
        }
        const entry = queued[i]!;
        const buf = await entry.file.arrayBuffer();
        zipInput[entry.archivePath] = new Uint8Array(buf);
        stagedBytes += entry.file.size;
        setProgress({
          percent: Math.min(20, Math.round(((i + 1) / queued.length) * 20)),
          message: `Staged ${i + 1} of ${queued.length}: ${entry.archivePath}`,
        });
      }

      const transferList = Object.values(zipInput).map((v) => v.buffer);
      // Do NOT pass maxSizeMB for Record<string, Uint8Array> — WorkerOrchestrator.getPayloadSize falls back to JSON.stringify on plain objects.
      const zipped = await workerOrchestrator.dispatch<Uint8Array>(
        "createZip",
        [zipInput, { level }],
        transferList,
        (p) => {
          if (!controller.signal.aborted) {
            const pct = 20 + Math.round(Math.max(0, Math.min(100, p.percent)) * 0.3);
            setProgress({
              percent: pct,
              message: p.message || "Compressing ZIP in worker…",
            });
          }
        },
        controller.signal,
        true,
        0,
        undefined,
        180000
      );

      if (controller.signal.aborted) return;

      const innerZipName = normalizeInnerZipName(archiveBaseName);
      const zipBlob = new Blob([new Uint8Array(zipped)], {
        type: "application/zip",
      });

      setProgress({
        percent: 52,
        message: "Deriving AES-256 key and encrypting envelope…",
      });

      const encRes = await workerOrchestrator.dispatch<KvencEncryptResult>(
        "encryptFileEnvelope",
        [
          zipBlob,
          createPassword,
          {
            fileName: innerZipName,
            mimeType: "application/zip",
            iterations: KVENC_DEFAULT_ITERATIONS,
            maxFileBytes: KVENC_DEFAULT_MAX_FILE_BYTES,
          },
        ],
        undefined,
        (p) => {
          if (!controller.signal.aborted) {
            const pct = 52 + Math.round(Math.max(0, Math.min(100, p.percent)) * 0.48);
            setProgress({
              percent: Math.min(100, pct),
              message: p.message || "Encrypting .zip.kvenc chunks…",
            });
          }
        },
        controller.signal,
        false,
        0,
        260,
        180000
      );

      if (controller.signal.aborted) return;

      setCreateResult({
        blob: encRes.blob,
        outputFileName: encRes.outputFileName,
        innerZipName,
        originalBytes: stagedBytes,
        zipBytes: zipBlob.size,
        encryptedBytes: encRes.encryptedSize,
        fileCount: queued.length,
        level,
        chunks: encRes.header.chunkCount,
        iterations: encRes.header.iter,
      });
      setProgress({ percent: 100, message: "Encrypted bundle ready." });
    } catch (err: unknown) {
      if (isAbortError(err, controller.signal)) {
        setError("Operation cancelled.");
        setProgress(null);
      } else {
        logger.error("Encrypted ZIP creation failed", {
          toolId: "encrypted-zip",
          error: err,
        });
        setError(
          err instanceof Error
            ? err.message
            : "Failed to create encrypted bundle."
        );
        setProgress(null);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  }, [archiveBaseName, confirmPassword, createPassword, level]);

  const handleDownloadCreated = useCallback(() => {
    if (!createResult) return;
    blobManager.download(createResult.blob, createResult.outputFileName);
  }, [createResult]);

  const handleOpenFileSelected = useCallback((files: FileList | File[]) => {
    const file = files[0];
    setOpenedBundle(null);
    setInspectResult(null);
    setExtractResult(null);
    setError(null);
    setProgress(null);

    if (!file) {
      setOpenFile(null);
      return;
    }
    if (file.size > KVENC_DEFAULT_MAX_FILE_BYTES) {
      setOpenFile(null);
      setError(
        `File exceeds maximum supported size (${Math.round(KVENC_DEFAULT_MAX_FILE_BYTES / (1024 * 1024))} MB).`
      );
      return;
    }
    setOpenFile(file);
  }, []);

  const clearOpenAll = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setOpenFile(null);
    setOpenPassword("");
    setOpenedBundle(null);
    setInspectResult(null);
    setExtractResult(null);
    setExtractingPath(null);
    setIsProcessing(false);
    setProgress(null);
    setError(null);
  }, []);

  const handleOpenBundle = useCallback(async () => {
    if (!openFile) {
      setError("Select a .zip.kvenc (or .kvenc) file first.");
      return;
    }
    if (!openPassword) {
      setError("Enter the passphrase used to encrypt this bundle.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setOpenedBundle(null);
    setInspectResult(null);
    setExtractResult(null);
    setProgress({ percent: 4, message: "Validating envelope header…" });

    try {
      const decRes = await workerOrchestrator.dispatch<KvencDecryptResult>(
        "decryptFileEnvelope",
        [openFile, openPassword, { maxFileBytes: KVENC_DEFAULT_MAX_FILE_BYTES }],
        undefined,
        (p) => {
          if (!controller.signal.aborted) {
            const pct = Math.round(Math.max(0, Math.min(100, p.percent)) * 0.75);
            setProgress({
              percent: Math.max(4, pct),
              message: p.message || "Decrypting & verifying chunks…",
            });
          }
        },
        controller.signal,
        false,
        0,
        260,
        180000
      );

      if (controller.signal.aborted) return;

      setProgress({
        percent: 82,
        message: "Inspecting ZIP Central Directory safely…",
      });

      try {
        const inspectBuf = await decRes.blob.arrayBuffer();
        if (controller.signal.aborted) return;

        const info = await workerOrchestrator.dispatch<ZipInspectResult>(
          "inspectZip",
          [inspectBuf, DEFAULT_ARCHIVE_LIMITS],
          [inspectBuf],
          undefined,
          controller.signal,
          true,
          0,
          260,
          60000
        );

        if (controller.signal.aborted) return;

        setOpenedBundle({
          zipBlob: decRes.blob,
          fileName: decRes.fileName,
          mimeType: decRes.mimeType,
          size: decRes.size,
          chunks: decRes.header.chunkCount,
          iterations: decRes.header.iter,
          isValidZip: true,
        });
        setInspectResult(info);
        setProgress({ percent: 100, message: "Bundle decrypted and inspected." });
      } catch (zipErr: unknown) {
        if (isAbortError(zipErr, controller.signal)) {
          throw zipErr;
        }
        const reason =
          zipErr instanceof Error
            ? zipErr.message
            : "Decrypted payload could not be parsed as a valid ZIP archive.";
        setOpenedBundle({
          zipBlob: decRes.blob,
          fileName: decRes.fileName,
          mimeType: decRes.mimeType,
          size: decRes.size,
          chunks: decRes.header.chunkCount,
          iterations: decRes.header.iter,
          isValidZip: false,
          nonZipReason: reason,
        });
        setProgress({
          percent: 100,
          message: "Envelope decrypted (non-ZIP or unsupported archive).",
        });
      }
    } catch (err: unknown) {
      if (isAbortError(err, controller.signal)) {
        setError("Operation cancelled.");
        setProgress(null);
      } else {
        logger.error("Encrypted ZIP open failed", {
          toolId: "encrypted-zip",
          error: err,
        });
        setError(
          err instanceof Error
            ? err.message
            : "Failed to decrypt or inspect bundle."
        );
        setProgress(null);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  }, [openFile, openPassword]);

  const handleDownloadDecryptedZip = useCallback(() => {
    if (!openedBundle) return;
    blobManager.download(openedBundle.zipBlob, openedBundle.fileName);
  }, [openedBundle]);

  const handleExtractSingle = useCallback(
    async (entry: ZipEntryInfo) => {
      if (!openedBundle || !openedBundle.isValidZip) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsProcessing(true);
      setExtractingPath(entry.path);
      setError(null);
      setProgress({ percent: 10, message: `Extracting ${entry.path}…` });

      try {
        const extractBuf = await openedBundle.zipBlob.arrayBuffer();
        if (controller.signal.aborted) return;

        const res = await workerOrchestrator.dispatch<ZipExtractResult>(
          "extractZip",
          [
            extractBuf,
            { selectedPaths: [entry.path], limits: DEFAULT_ARCHIVE_LIMITS },
          ],
          [extractBuf],
          (p) => {
            if (!controller.signal.aborted) {
              setProgress({
                percent: Math.max(10, Math.min(100, p.percent)),
                message: p.message || `Extracting ${entry.path}…`,
              });
            }
          },
          controller.signal,
          true,
          0,
          260,
          120000
        );

        if (controller.signal.aborted) return;

        const extracted = res.files[0];
        if (!extracted) {
          const skipReason =
            res.skipped[0]?.reason || "Entry was blocked by archive safety rules.";
          setError(`Could not extract "${entry.path}": ${skipReason}`);
          setProgress(null);
          return;
        }

        const outBlob = new Blob([new Uint8Array(extracted.data)], {
          type: "application/octet-stream",
        });
        blobManager.download(outBlob, getDownloadBasename(extracted.path));
        setProgress({
          percent: 100,
          message: `Downloaded ${getDownloadBasename(extracted.path)}.`,
        });
      } catch (err: unknown) {
        if (isAbortError(err, controller.signal)) {
          setError("Extraction cancelled.");
          setProgress(null);
        } else {
          logger.error("Single entry extraction failed", {
            toolId: "encrypted-zip",
            error: err,
          });
          setError(
            err instanceof Error ? err.message : "Failed to extract file."
          );
          setProgress(null);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setExtractingPath(null);
        setIsProcessing(false);
      }
    },
    [openedBundle]
  );

  const handleExtractAllSafe = useCallback(async () => {
    if (!openedBundle || !openedBundle.isValidZip || safeEntries.length === 0) {
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setExtractResult(null);
    setError(null);
    setProgress({ percent: 5, message: "Extracting all safe entries…" });

    try {
      const extractBuf = await openedBundle.zipBlob.arrayBuffer();
      if (controller.signal.aborted) return;

      const res = await workerOrchestrator.dispatch<ZipExtractResult>(
        "extractZip",
        [
          extractBuf,
          {
            selectedPaths: safeEntries.map((e) => e.path),
            limits: DEFAULT_ARCHIVE_LIMITS,
          },
        ],
        [extractBuf],
        (p) => {
          if (!controller.signal.aborted) {
            setProgress({
              percent: Math.max(5, Math.min(100, p.percent)),
              message: p.message || "Extracting files…",
            });
          }
        },
        controller.signal,
        true,
        0,
        260,
        120000
      );

      if (controller.signal.aborted) return;

      setExtractResult(res);
      setProgress({
        percent: 100,
        message: `Extracted ${res.files.length} safe file(s).`,
      });
    } catch (err: unknown) {
      if (isAbortError(err, controller.signal)) {
        setError("Extraction cancelled.");
        setProgress(null);
      } else {
        logger.error("Batch extraction failed", {
          toolId: "encrypted-zip",
          error: err,
        });
        setError(err instanceof Error ? err.message : "Failed to extract files.");
        setProgress(null);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  }, [openedBundle, safeEntries]);

  const clampedPercent = progress
    ? Math.max(0, Math.min(100, progress.percent))
    : 0;
  const previewOutputName = `${normalizeInnerZipName(archiveBaseName)}.kvenc`;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <div className="flex flex-wrap items-center gap-3">
        <PrivacyBadge message="100% local Web Workers + Web Crypto — zero uploads" />
      </div>

      <div
        role="note"
        className="p-4 sm:p-5 rounded-2xl bg-warning/10 border border-warning/30 text-warning flex items-start gap-3 min-w-0 max-w-full"
      >
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs sm:text-sm space-y-1 min-w-0">
          <p className="font-bold">
            Prototype container (<code>.zip.kvenc v1</code>) — NOT standard WinZip
            AES-256 / ZipCrypto.
          </p>
          <p className="text-text-2 leading-relaxed">
            This tool wraps a standard ZIP created in a Web Worker inside
            KaruviLab&apos;s <code>.kvenc v1</code> AES-256-GCM authenticated
            envelope, so both the filename list and file contents are completely
            encrypted. External tools like 7-Zip or macOS Archive Utility cannot
            open <code>.zip.kvenc</code> directly; use this tool&apos;s{" "}
            <strong>Open Encrypted Bundle</strong> tab or{" "}
            <strong>Decrypt File</strong> in AES Encrypt / Decrypt.
          </p>
        </div>
      </div>

      <ToolWorkspace<ToolTab>
        layout={activeTab === "create" ? "split" : "stacked"}
        tabs={{
          options: [
            {
              id: "create",
              label: "Create Encrypted Bundle",
              icon: <Lock className="w-4 h-4" aria-hidden="true" />,
            },
            {
              id: "open",
              label: "Open Encrypted Bundle",
              icon: <Unlock className="w-4 h-4" aria-hidden="true" />,
            },
          ],
          activeId: activeTab,
          onChange: switchTab,
        }}
        input={
          activeTab === "create" ? (
            <div className="space-y-4 min-w-0 max-w-full">
              <DropZone
                onFilesSelected={addFiles}
                accept="*"
                multiple
                title="Drop files to encrypt into a .zip.kvenc bundle"
                description={`Up to ${MAX_CREATE_ENTRIES} entries · ${formatBytes(MAX_CREATE_TOTAL_BYTES)} total input limit`}
                icon={<FileArchive className="w-8 h-8" aria-hidden="true" />}
              />

              <div className="flex flex-wrap gap-3">
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
                    e.target.value = "";
                  }}
                  aria-label="Add folder preserving relative paths"
                />
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  disabled={isProcessing}
                  className="min-h-11 px-4 rounded-xl bg-surface border border-border text-sm font-semibold flex items-center gap-2 hover:bg-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" aria-hidden="true" />
                  Add Folder
                </button>

                {entries.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCreateAll}
                    disabled={isProcessing}
                    className="min-h-11 px-4 rounded-xl bg-error/10 text-error text-sm font-semibold hover:bg-error/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    Clear All ({entries.length})
                  </button>
                )}
              </div>

              {createNotice && (
                <p
                  role="status"
                  className="text-xs text-warning bg-warning/10 border border-warning/30 rounded-xl p-3"
                >
                  {createNotice}
                </p>
              )}

              {entries.length > 0 && (
                <div className="border border-border rounded-xl bg-surface overflow-hidden min-w-0">
                  <div className="px-4 py-2.5 bg-elevated border-b border-border flex items-center justify-between gap-2 text-xs font-semibold text-text-muted tabular-nums">
                    <span>
                      {entries.length} / {MAX_CREATE_ENTRIES} file
                      {entries.length === 1 ? "" : "s"}
                    </span>
                    <span>
                      {formatBytes(totalOriginalBytes)} /{" "}
                      {formatBytes(MAX_CREATE_TOTAL_BYTES)}
                    </span>
                  </div>
                  <ul className="max-h-60 overflow-y-auto divide-y divide-border/50">
                    {entries.map((entry) => (
                      <li
                        key={entry.id}
                        className="px-4 py-2 flex items-center justify-between gap-2 min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className="font-mono text-xs text-text truncate"
                            title={entry.archivePath}
                          >
                            {entry.archivePath}
                            {entry.wasRenamed ? " (renamed)" : ""}
                          </p>
                          <p className="text-tiny text-text-muted tabular-nums">
                            {formatBytes(entry.file.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeEntry(entry.id)}
                          disabled={isProcessing}
                          aria-label={`Remove ${entry.archivePath}`}
                          className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-text-muted hover:text-error disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 min-w-0 max-w-full">
              <DropZone
                onFilesSelected={handleOpenFileSelected}
                accept=".kvenc,application/octet-stream"
                multiple={false}
                title={
                  openFile
                    ? openFile.name
                    : "Drop a .zip.kvenc encrypted bundle"
                }
                description={
                  openFile
                    ? formatBytes(openFile.size)
                    : `Max ${Math.round(KVENC_DEFAULT_MAX_FILE_BYTES / (1024 * 1024))} MB · Authenticated chunked AES-256-GCM`
                }
                icon={<FolderOpen className="w-8 h-8" aria-hidden="true" />}
              />

              {openFile && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-text-muted break-all tabular-nums min-w-0">
                    Loaded:{" "}
                    <span className="font-mono text-text">{openFile.name}</span>{" "}
                    ({formatBytes(openFile.size)})
                  </p>
                  <button
                    type="button"
                    onClick={clearOpenAll}
                    disabled={isProcessing}
                    className="min-h-11 px-3 rounded-xl bg-error/10 text-error text-xs font-bold flex items-center gap-1.5 hover:bg-error/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </div>
              )}

              <ToolInput
                id="encrypted-zip-open-password"
                type="password"
                label="Bundle Passphrase"
                placeholder="Enter passphrase to decrypt and inspect"
                value={openPassword}
                onChange={setOpenPassword}
                autoComplete="current-password"
              />

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleOpenBundle}
                  disabled={isProcessing || !openFile || !openPassword}
                  className="flex-1 min-w-0 min-h-12 px-5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  {isProcessing && !extractingPath ? (
                    <>
                      <RefreshCw
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Decrypting &amp; Inspecting…</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-4 h-4" aria-hidden="true" />
                      <span>Decrypt &amp; Inspect Bundle</span>
                    </>
                  )}
                </button>

                {isProcessing && (
                  <button
                    type="button"
                    onClick={cancelOperation}
                    className="min-h-12 px-4 rounded-xl bg-error/10 border border-error/30 text-error font-bold text-sm flex items-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                    Cancel
                  </button>
                )}
              </div>

              {progress && (
                <div
                  aria-live="polite"
                  className="p-4 rounded-xl bg-elevated border border-border space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-text tabular-nums">
                    <span className="truncate">{progress.message}</span>
                    <span className="font-bold shrink-0">{clampedPercent}%</span>
                  </div>
                  <div className="w-full h-2 bg-border rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${clampedPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2"
                >
                  <AlertCircle
                    className="w-5 h-5 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="break-words min-w-0">{error}</span>
                </div>
              )}
            </div>
          )
        }
        optionsPanel={
          activeTab === "create" ? (
            <div className="space-y-4 min-w-0 max-w-full">
              <div className="space-y-1.5">
                <ToolInput
                  id="encrypted-zip-name"
                  label="Output Bundle Name"
                  value={archiveBaseName}
                  onChange={setArchiveBaseName}
                  placeholder="secure-bundle"
                  description={`Saves as ${previewOutputName}`}
                  mono
                />
              </div>

              <div className="space-y-2">
                <span className="text-sm font-bold text-text-2 block">
                  Compression Level
                </span>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0"
                  role="group"
                  aria-label="ZIP compression level"
                >
                  {COMPRESSION_PRESETS.map((preset) => (
                    <button
                      key={preset.level}
                      type="button"
                      aria-pressed={level === preset.level}
                      onClick={() => setLevel(preset.level)}
                      disabled={isProcessing}
                      className={`min-h-11 p-3 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer disabled:opacity-50 min-w-0 ${
                        level === preset.level
                          ? "bg-primary/10 border-primary text-primary"
                          : "bg-bg border-border text-text-2 hover:border-primary/40"
                      }`}
                    >
                      <span className="block text-xs font-bold">
                        {preset.label}
                      </span>
                      <span className="block text-tiny text-text-muted mt-0.5">
                        {preset.detail}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <ToolInput
                id="encrypted-zip-create-password"
                type="password"
                label="Passphrase"
                placeholder="Enter a strong passphrase (PBKDF2 600,000 iterations)"
                value={createPassword}
                onChange={setCreatePassword}
                autoComplete="new-password"
              />

              <ToolInput
                id="encrypted-zip-confirm-password"
                type="password"
                label="Confirm Passphrase"
                placeholder="Re-enter passphrase"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                error={
                  passwordsMismatch ? "Passphrases do not match." : undefined
                }
              />

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleCreateBundle}
                  disabled={
                    entries.length === 0 ||
                    !createPassword ||
                    !confirmPassword ||
                    passwordsMismatch ||
                    isProcessing
                  }
                  className="flex-1 min-w-0 min-h-12 px-5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Building &amp; Encrypting…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span>Create Encrypted Bundle</span>
                    </>
                  )}
                </button>

                {isProcessing && (
                  <button
                    type="button"
                    onClick={cancelOperation}
                    className="min-h-12 px-4 rounded-xl bg-error/10 border border-error/30 text-error font-bold text-sm flex items-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ) : undefined
        }
        output={
          activeTab === "create" ? (
            <div
              className="space-y-4 min-w-0 max-w-full"
              aria-live="polite"
            >
              {isProcessing && progress && (
                <div className="p-4 rounded-xl bg-elevated border border-border space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-text tabular-nums">
                    <span className="truncate">{progress.message}</span>
                    <span className="font-bold shrink-0">{clampedPercent}%</span>
                  </div>
                  <div className="w-full h-2 bg-border rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${clampedPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2"
                >
                  <AlertCircle
                    className="w-5 h-5 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="break-words min-w-0">{error}</span>
                </div>
              )}

              {createResult ? (
                <div className="p-4 sm:p-5 rounded-2xl bg-success/10 border border-success/25 space-y-4 min-w-0">
                  <div className="flex items-start gap-3 min-w-0">
                    <CheckCircle2
                      className="w-6 h-6 text-success shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <h2 className="font-bold text-text text-base break-all">
                        {createResult.outputFileName}
                      </h2>
                      <p className="text-xs text-text-muted tabular-nums">
                        {createResult.fileCount} file
                        {createResult.fileCount === 1 ? "" : "s"} · Level{" "}
                        {createResult.level} · AES-256-GCM (.kvenc v1)
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums min-w-0">
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        Input Files
                      </dt>
                      <dd className="text-sm font-bold text-text mt-1">
                        {formatBytes(createResult.originalBytes)}
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        Inner ZIP Size
                      </dt>
                      <dd className="text-sm font-bold text-text mt-1">
                        {formatBytes(createResult.zipBytes)}
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        Encrypted .zip.kvenc
                      </dt>
                      <dd className="text-sm font-bold text-text mt-1">
                        {formatBytes(createResult.encryptedBytes)}
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        Chunks / PBKDF2
                      </dt>
                      <dd className="text-sm font-bold text-text mt-1">
                        {createResult.chunks} ·{" "}
                        {createResult.iterations.toLocaleString()} iter
                      </dd>
                    </div>
                  </dl>

                  <p className="text-xs text-text-2 leading-relaxed">
                    Filenames are encrypted inside chunk 0 (
                    <code className="break-all">{createResult.innerZipName}</code>
                    ). Store your passphrase separately—without it, this bundle
                    cannot be decrypted.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCreated}
                      className="flex-1 min-w-0 min-h-12 px-4 rounded-xl bg-success text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Download {createResult.outputFileName}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateResult(null);
                        setProgress(null);
                      }}
                      className="min-h-12 px-4 rounded-xl border border-border bg-surface text-xs font-bold text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ) : !isProcessing && !error ? (
                <div className="min-h-48 border border-dashed border-border rounded-2xl p-4 sm:p-6 flex items-center justify-center text-center text-sm text-text-muted">
                  Add files or a folder, choose a compression level and
                  passphrase, then click Create Encrypted Bundle.
                </div>
              ) : null}
            </div>
          ) : (
            <div
              className="space-y-6 min-w-0 max-w-full"
              aria-live="polite"
            >
              {openedBundle && (
                <div className="p-4 sm:p-5 rounded-2xl bg-success/10 border border-success/25 space-y-4 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                    <div className="flex items-start gap-3 min-w-0">
                      <CheckCircle2
                        className="w-5 h-5 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <h2 className="font-bold text-text text-base break-all">
                          {openedBundle.fileName}
                        </h2>
                        <p className="text-xs text-text-muted tabular-nums">
                          {formatBytes(openedBundle.size)} ·{" "}
                          {openedBundle.chunks} authenticated chunk
                          {openedBundle.chunks === 1 ? "" : "s"} ·{" "}
                          {openedBundle.iterations.toLocaleString()} PBKDF2 iter
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadDecryptedZip}
                      className="min-h-11 px-4 rounded-xl bg-success text-white font-bold text-xs flex items-center gap-1.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Download Decrypted{" "}
                      {openedBundle.isValidZip ? ".zip" : "File"}
                    </button>
                  </div>

                  {!openedBundle.isValidZip && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs space-y-1"
                    >
                      <p className="font-bold">
                        Envelope decrypted cleanly, but the payload is not a
                        valid supported ZIP archive.
                      </p>
                      <p className="break-words">
                        {openedBundle.nonZipReason} MIME type:{" "}
                        <code>{openedBundle.mimeType}</code>. You can still
                        download the decrypted file above.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {inspectResult && (
                <div className="space-y-4 min-w-0 max-w-full">
                  <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums min-w-0">
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        ZIP Entries
                      </dt>
                      <dd className="text-base font-bold text-text mt-1">
                        {inspectResult.entryCount}
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        Compressed Bytes
                      </dt>
                      <dd className="text-base font-bold text-text mt-1">
                        {formatBytes(inspectResult.totalCompressedBytes)}
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                      <dt className="text-text-muted uppercase font-bold">
                        Declared Uncompressed
                      </dt>
                      <dd className="text-base font-bold text-text mt-1">
                        {formatBytes(
                          inspectResult.totalDeclaredUncompressedBytes
                        )}
                      </dd>
                    </div>
                  </dl>

                  {inspectResult.warnings.length > 0 && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs space-y-1"
                    >
                      <p className="font-bold flex items-center gap-1.5">
                        <ShieldAlert
                          className="w-4 h-4 shrink-0"
                          aria-hidden="true"
                        />
                        Archive Safety Warnings
                      </p>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {inspectResult.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-text-muted tabular-nums">
                      {safeEntries.length} safe file
                      {safeEntries.length === 1 ? "" : "s"} available to extract
                      individually or all at once.
                    </p>
                    <button
                      type="button"
                      onClick={handleExtractAllSafe}
                      disabled={isProcessing || safeEntries.length === 0}
                      className="min-h-11 px-4 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Extract All Safe ({safeEntries.length})
                    </button>
                  </div>

                  <div className="overflow-x-auto w-full max-w-full min-w-0 border border-border rounded-xl bg-surface">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-elevated border-b border-border text-text-muted uppercase tracking-wider">
                        <tr>
                          <th className="p-3 whitespace-nowrap">Entry Path</th>
                          <th className="p-3 whitespace-nowrap">Uncompressed</th>
                          <th className="p-3 whitespace-nowrap">Compressed</th>
                          <th className="p-3 whitespace-nowrap">Status</th>
                          <th className="p-3 whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {inspectResult.entries.map((entry, idx) => {
                          const canExtract = isSelectableEntry(entry);
                          const rowBusy = extractingPath === entry.path;
                          return (
                            <tr key={`${entry.rawName}-${idx}`}>
                              <td className="p-3 font-mono break-all min-w-[160px]">
                                {entry.rawName}
                              </td>
                              <td className="p-3 tabular-nums whitespace-nowrap">
                                {formatBytes(entry.uncompressedSize)}
                              </td>
                              <td className="p-3 tabular-nums whitespace-nowrap">
                                {formatBytes(entry.compressedSize)}
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                {entry.isDirectory ? (
                                  <span className="text-text-muted">Folder</span>
                                ) : !entry.isSafe ? (
                                  <span className="px-2 py-0.5 rounded bg-error/10 text-error border border-error/25 font-bold">
                                    Blocked: {entry.unsafeReason || "Unsafe"}
                                  </span>
                                ) : entry.isEncrypted ? (
                                  <span className="px-2 py-0.5 rounded bg-warning/10 text-warning border border-warning/25 font-bold">
                                    Inner Encrypted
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
                              <td className="p-3 whitespace-nowrap">
                                {canExtract ? (
                                  <button
                                    type="button"
                                    onClick={() => handleExtractSingle(entry)}
                                    disabled={isProcessing}
                                    aria-label={`Extract ${entry.path}`}
                                    className="min-h-11 px-3 rounded-lg bg-primary/10 border border-primary/30 text-primary font-bold flex items-center gap-1.5 hover:bg-primary/20 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                                  >
                                    {rowBusy ? (
                                      <RefreshCw
                                        className="w-3.5 h-3.5 animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Download
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>Extract</span>
                                  </button>
                                ) : (
                                  <span className="text-text-muted">—</span>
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
                <div className="space-y-4 min-w-0">
                  <div className="p-4 rounded-xl bg-success/10 border border-success/25 text-success flex items-start gap-3">
                    <CheckCircle2
                      className="w-5 h-5 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="text-sm">
                      <p className="font-bold">
                        Extracted {extractResult.files.length} file
                        {extractResult.files.length === 1 ? "" : "s"} (
                        {formatBytes(extractResult.totalExtractedBytes)})
                      </p>
                      <p className="text-xs text-text-2">
                        Download any file below individually.
                      </p>
                    </div>
                  </div>

                  {extractResult.files.length > 0 && (
                    <ul className="border border-border rounded-xl bg-surface divide-y divide-border/50">
                      {extractResult.files.map((file) => (
                        <li
                          key={file.path}
                          className="p-3 flex flex-wrap items-center justify-between gap-3 min-w-0"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-xs text-text break-all">
                              {file.path}
                            </p>
                            <p className="text-tiny text-text-muted tabular-nums">
                              {formatBytes(file.size)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              blobManager.download(
                                new Blob([new Uint8Array(file.data)], {
                                  type: "application/octet-stream",
                                }),
                                getDownloadBasename(file.path)
                              )
                            }
                            className="min-h-11 px-4 rounded-lg bg-primary text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            Download
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {extractResult.skipped.length > 0 && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs space-y-2"
                    >
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle
                          className="w-4 h-4 shrink-0"
                          aria-hidden="true"
                        />
                        Skipped Entries ({extractResult.skipped.length})
                      </p>
                      <ul className="list-disc pl-5 space-y-1">
                        {extractResult.skipped.map((item, idx) => (
                          <li key={`${item.path}-${idx}`} className="break-all">
                            <span className="font-mono">{item.path}</span>:{" "}
                            {item.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {!openedBundle && !isProcessing && !error && (
                <div className="min-h-40 border border-dashed border-border rounded-2xl p-4 sm:p-6 flex items-center justify-center text-center text-sm text-text-muted">
                  Upload a .zip.kvenc bundle and enter its passphrase to verify
                  integrity, inspect the Central Directory safely, and extract
                  files locally.
                </div>
              )}
            </div>
          )
        }
      />
    </div>
  );
}
