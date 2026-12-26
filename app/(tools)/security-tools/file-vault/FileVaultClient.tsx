"use client";

import React, { useState, useEffect, useCallback, useRef, useId, useMemo, memo } from "react";
import Link from "next/link";
import {
  localSecureVault,
  VAULT_DB_NAME,
  VAULT_DB_VERSION,
  type VaultEntrySummary,
} from "@/src/lib/vault-store";
import {
  KVENC_DEFAULT_ITERATIONS,
  KVENC_DEFAULT_MAX_FILE_BYTES,
  type KvencProgress,
} from "@/src/lib/crypto-envelope";
import { blobManager } from "@/src/lib/blob-manager";
import { formatFileSize } from "@/src/lib/file-utils";
import { formatError } from "@/src/lib/formatError";
import { logger } from "@/src/lib/logger";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { StatusBadge } from "@/components/system/StatusBadge";
import { cn } from "@/src/lib/utils";
import {
  Lock,
  Unlock,
  Upload,
  Download,
  Trash2,
  RefreshCw,
  XCircle,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  HardDrive,
  Archive,
  KeyRound,
  Info,
} from "lucide-react";

const TOOL_ID = "file-vault";
const MAX_LABEL_LENGTH = 80;
const MAX_FILE_MB = Math.round(KVENC_DEFAULT_MAX_FILE_BYTES / (1024 * 1024));

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

function formatTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return "Unknown date";
  }
}

interface EntryNotice {
  type: "success" | "error";
  message: string;
}

interface VaultEntryCardProps {
  entry: VaultEntrySummary;
  isUnlockOpen: boolean;
  isDeleteConfirmOpen: boolean;
  isUnlocking: boolean;
  isExporting: boolean;
  isDeleting: boolean;
  unlockProgress: KvencProgress | null;
  entryNotice: EntryNotice | null;
  onToggleUnlock: (id: string) => void;
  onCancelUnlock: (id: string) => void;
  onSubmitUnlock: (id: string, passphrase: string) => Promise<void>;
  onExport: (id: string) => Promise<void>;
  onToggleDeleteConfirm: (id: string) => void;
  onConfirmDelete: (id: string) => Promise<void>;
  onCancelDelete: (id: string) => void;
}

const VaultEntryCard = memo(function VaultEntryCard({
  entry,
  isUnlockOpen,
  isDeleteConfirmOpen,
  isUnlocking,
  isExporting,
  isDeleting,
  unlockProgress,
  entryNotice,
  onToggleUnlock,
  onCancelUnlock,
  onSubmitUnlock,
  onExport,
  onToggleDeleteConfirm,
  onConfirmDelete,
  onCancelDelete,
}: VaultEntryCardProps) {
  const [passphrase, setPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const inputId = useId();

  useEffect(() => {
    if (!isUnlockOpen) {
      setPassphrase("");
      setShowPassphrase(false);
    }
  }, [isUnlockOpen]);

  const handleFormSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!passphrase || isUnlocking) return;
      const submitted = passphrase;
      await onSubmitUnlock(entry.id, submitted);
      setPassphrase("");
      setShowPassphrase(false);
    },
    [entry.id, isUnlocking, onSubmitUnlock, passphrase]
  );

  return (
    <article
      className="min-w-0 max-w-full rounded-2xl border border-border bg-bg p-4 space-y-3"
      aria-label={entry.label ? `Vault entry ${entry.label}` : `Vault entry ${entry.id}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 min-w-0">
        <div className="min-w-0 flex-1 space-y-1.5">
          {entry.label ? (
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <p className="text-sm font-bold text-text break-words min-w-0">
                {entry.label}
              </p>
              <Badge variant="warning" size="sm">
                Unencrypted label
              </Badge>
            </div>
          ) : (
            <p className="text-sm font-semibold text-text-2">
              Unlabeled encrypted file
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-3 min-w-0">
            <span className="font-mono break-all min-w-0">
              ID: <span className="text-text-2">{entry.id}</span>
            </span>
            <span className="tabular-nums whitespace-nowrap">
              Encrypted: <strong className="text-text-2">{formatFileSize(entry.encryptedSize)}</strong>
            </span>
            <span className="tabular-nums whitespace-nowrap">
              Added: <strong className="text-text-2">{formatTimestamp(entry.createdAt)}</strong>
            </span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-1.5">
          <Badge variant="neutral" size="sm">
            .kvenc v1
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onToggleUnlock(entry.id)}
          aria-expanded={isUnlockOpen}
          disabled={isDeleting}
          className="min-h-11 px-3.5 py-2 rounded-xl bg-primary text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-primary-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
        >
          <Unlock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isUnlockOpen ? "Hide Unlock" : "Unlock & Download"}</span>
        </button>

        <button
          type="button"
          onClick={() => void onExport(entry.id)}
          disabled={isExporting || isDeleting}
          className="min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-surface text-text text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
        >
          <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isExporting ? "Exporting..." : "Export .kvenc Backup"}</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleDeleteConfirm(entry.id)}
          aria-expanded={isDeleteConfirmOpen}
          disabled={isUnlocking || isDeleting}
          className="min-h-11 px-3.5 py-2 rounded-xl border border-error/30 bg-error/10 text-error text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-error/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
        >
          <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Delete</span>
        </button>
      </div>

      {isUnlockOpen && (
        <form
          onSubmit={handleFormSubmit}
          className="min-w-0 rounded-xl border border-border bg-surface p-3.5 sm:p-4 space-y-3"
        >
          <div className="space-y-1.5 min-w-0">
            <label
              htmlFor={inputId}
              className="text-xs font-bold text-text-2 flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
              <span>Passphrase for entry {entry.id.slice(0, 8)}...</span>
            </label>
            <div className="flex items-stretch gap-2 min-w-0">
              <input
                id={inputId}
                type={showPassphrase ? "text" : "password"}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                disabled={isUnlocking}
                autoComplete="current-password"
                placeholder="Enter exact passphrase to decrypt"
                className="flex-1 min-w-0 min-h-11 px-3.5 py-2 rounded-input border border-border bg-bg text-sm text-text placeholder:text-text-3/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassphrase((prev) => !prev)}
                aria-label={showPassphrase ? "Hide passphrase" : "Show passphrase"}
                aria-pressed={showPassphrase}
                className="min-h-11 min-w-11 px-2.5 rounded-input border border-border bg-bg text-text-2 hover:text-text inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
              >
                {showPassphrase ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {isUnlocking && unlockProgress && (
            <div aria-live="polite" className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs text-text-3 tabular-nums">
                <span className="truncate">{unlockProgress.message}</span>
                <span className="shrink-0">{unlockProgress.percent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-bg border border-border overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, unlockProgress.percent))}%` }}
                  role="progressbar"
                  aria-label="Decryption progress"
                  aria-valuenow={unlockProgress.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!passphrase || isUnlocking}
              className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-primary-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isUnlocking ? "Decrypting..." : "Decrypt & Download"}</span>
            </button>
            <button
              type="button"
              onClick={() => onCancelUnlock(entry.id)}
              className="min-h-11 px-4 py-2 rounded-xl border border-border-strong bg-bg text-text-2 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
            >
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </form>
      )}

      {isDeleteConfirmOpen && (
        <div
          role="alert"
          className="min-w-0 rounded-xl border border-error/30 bg-error/10 p-3.5 sm:p-4 space-y-3"
        >
          <p className="text-xs sm:text-sm font-medium text-error leading-relaxed">
            Permanently delete this encrypted entry from <strong>{VAULT_DB_NAME}</strong>? This cannot be undone unless you already exported a <code>.kvenc</code> backup.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void onConfirmDelete(entry.id)}
              disabled={isDeleting}
              className="min-h-11 px-4 py-2 rounded-xl border border-error/40 bg-error/10 text-error text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-error/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isDeleting ? "Deleting..." : "Confirm Delete"}</span>
            </button>
            <button
              type="button"
              onClick={() => onCancelDelete(entry.id)}
              disabled={isDeleting}
              className="min-h-11 px-4 py-2 rounded-xl border border-border-strong bg-surface text-text text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {entryNotice && (
        <div
          role={entryNotice.type === "error" ? "alert" : "status"}
          aria-live={entryNotice.type === "error" ? "assertive" : "polite"}
          className={cn(
            "min-w-0 rounded-xl border p-3 text-xs sm:text-sm flex items-start gap-2",
            entryNotice.type === "success"
              ? "border-success/30 bg-success/10 text-success"
              : "border-error/30 bg-error/10 text-error"
          )}
        >
          {entryNotice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span className="break-words min-w-0">{entryNotice.message}</span>
        </div>
      )}
    </article>
  );
});

export default function FileVaultClient() {
  const fileInputId = useId();
  const labelInputId = useId();
  const labelWarningId = useId();
  const passphraseInputId = useId();
  const confirmInputId = useId();
  const confirmErrorId = useId();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addAbortRef = useRef<AbortController | null>(null);
  const unlockAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const [entries, setEntries] = useState<VaultEntrySummary[]>([]);
  const [isLoadingEntries, setIsLoadingEntries] = useState(true);
  const [vaultError, setVaultError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [label, setLabel] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [showAddPassphrase, setShowAddPassphrase] = useState(false);
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [addProgress, setAddProgress] = useState<KvencProgress | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  const [openUnlockId, setOpenUnlockId] = useState<string | null>(null);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [unlockProgress, setUnlockProgress] = useState<KvencProgress | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [entryNotices, setEntryNotices] = useState<Record<string, EntryNotice>>({});

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearingVault, setIsClearingVault] = useState(false);
  const [vaultBanner, setVaultBanner] = useState<EntryNotice | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      addAbortRef.current?.abort();
      unlockAbortRef.current?.abort();
    };
  }, []);

  const loadEntries = useCallback(async () => {
    setIsLoadingEntries(true);
    setVaultError(null);
    try {
      const list = await localSecureVault.listEntries();
      if (!mountedRef.current) return;
      setEntries(list);
    } catch (err) {
      logger.error("Failed to list local secure vault entries", {
        toolId: TOOL_ID,
        action: "listEntries",
        error: err,
      });
      if (!mountedRef.current) return;
      setVaultError(formatError(err));
    } finally {
      if (mountedRef.current) {
        setIsLoadingEntries(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const totalEncryptedBytes = useMemo(
    () => entries.reduce((sum, item) => sum + item.encryptedSize, 0),
    [entries]
  );

  const passphraseMismatch =
    confirmPassphrase.length > 0 && passphrase !== confirmPassphrase;
  const canSubmitAdd =
    Boolean(selectedFile) &&
    passphrase.length > 0 &&
    confirmPassphrase.length > 0 &&
    passphrase === confirmPassphrase &&
    !isEncrypting;

  const setEntryNotice = useCallback((id: string, notice: EntryNotice | null) => {
    setEntryNotices((prev) => {
      if (!notice) {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: notice };
    });
  }, []);

  const applySelectedFile = useCallback((file: File | null) => {
    setAddError(null);
    setAddSuccess(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > KVENC_DEFAULT_MAX_FILE_BYTES) {
      setSelectedFile(null);
      setAddError(
        `File exceeds maximum allowed size (${MAX_FILE_MB} MB). Select a smaller file.`
      );
      return;
    }
    setSelectedFile(file);
  }, []);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      applySelectedFile(e.target.files?.[0] ?? null);
      e.target.value = "";
    },
    [applySelectedFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      applySelectedFile(e.dataTransfer.files?.[0] ?? null);
    },
    [applySelectedFile]
  );

  const handleClearFile = useCallback(() => {
    applySelectedFile(null);
  }, [applySelectedFile]);

  const handleCancelAdd = useCallback(() => {
    addAbortRef.current?.abort();
    addAbortRef.current = null;
    setIsEncrypting(false);
    setAddProgress(null);
    setAddError("Encryption cancelled. No entry was added to the vault.");
  }, []);

  const handleAddSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setAddError(null);
      setAddSuccess(null);
      setVaultBanner(null);

      if (!selectedFile) {
        setAddError("Please select a file to encrypt and store.");
        return;
      }
      if (!passphrase) {
        setAddError("Please enter a passphrase.");
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setAddError("Passphrases do not match.");
        return;
      }

      addAbortRef.current?.abort();
      const controller = new AbortController();
      addAbortRef.current = controller;

      setIsEncrypting(true);
      setAddProgress({
        percent: 2,
        completedBytes: 0,
        totalBytes: selectedFile.size,
        message: "Preparing encryption...",
      });

      try {
        const trimmedLabel = label.trim().slice(0, MAX_LABEL_LENGTH);
        const summary = await localSecureVault.storeEncryptedFile(selectedFile, passphrase, {
          fileName: selectedFile.name,
          mimeType: selectedFile.type || "application/octet-stream",
          ...(trimmedLabel ? { label: trimmedLabel } : {}),
          iterations: KVENC_DEFAULT_ITERATIONS,
          signal: controller.signal,
          onProgress: (p) => {
            if (mountedRef.current && !controller.signal.aborted) {
              setAddProgress(p);
            }
          },
        });

        if (!mountedRef.current || controller.signal.aborted) return;

        // Clear references from React state (note: GC timing is controlled by the JS engine).
        setSelectedFile(null);
        setLabel("");
        setPassphrase("");
        setConfirmPassphrase("");
        setShowAddPassphrase(false);
        setAddProgress(null);
        setAddSuccess(
          `Encrypted and stored in ${VAULT_DB_NAME} as entry ${summary.id} (${formatFileSize(
            summary.encryptedSize
          )}).`
        );
        await loadEntries();
      } catch (err) {
        if (!mountedRef.current) return;
        if (controller.signal.aborted || isAbortError(err)) {
          setAddError("Encryption cancelled. No entry was added to the vault.");
        } else {
          logger.error("Failed to encrypt and store file in vault", {
            toolId: TOOL_ID,
            action: "storeEncryptedFile",
            error: err,
          });
          setAddError(formatError(err));
        }
        setAddProgress(null);
      } finally {
        if (addAbortRef.current === controller) {
          addAbortRef.current = null;
        }
        if (mountedRef.current) {
          setIsEncrypting(false);
        }
      }
    },
    [confirmPassphrase, label, loadEntries, passphrase, selectedFile]
  );

  const handleToggleUnlock = useCallback(
    (id: string) => {
      if (unlockingId === id) {
        unlockAbortRef.current?.abort();
        unlockAbortRef.current = null;
        setUnlockingId(null);
        setUnlockProgress(null);
      }
      setConfirmDeleteId((prev) => (prev === id ? null : prev));
      setEntryNotice(id, null);
      setOpenUnlockId((prev) => {
        if (prev === id) return null;
        if (unlockAbortRef.current) {
          unlockAbortRef.current.abort();
          unlockAbortRef.current = null;
          setUnlockingId(null);
          setUnlockProgress(null);
        }
        return id;
      });
    },
    [setEntryNotice, unlockingId]
  );

  const handleCancelUnlock = useCallback(
    (id: string) => {
      if (unlockingId === id) {
        unlockAbortRef.current?.abort();
        unlockAbortRef.current = null;
        setUnlockingId(null);
        setUnlockProgress(null);
        setEntryNotice(id, { type: "error", message: "Decryption cancelled." });
      } else {
        setEntryNotice(id, null);
      }
      setOpenUnlockId((prev) => (prev === id ? null : prev));
    },
    [setEntryNotice, unlockingId]
  );

  const handleSubmitUnlock = useCallback(
    async (id: string, entryPassphrase: string) => {
      unlockAbortRef.current?.abort();
      const controller = new AbortController();
      unlockAbortRef.current = controller;

      setUnlockingId(id);
      setEntryNotice(id, null);
      setUnlockProgress({
        percent: 2,
        completedBytes: 0,
        totalBytes: 1,
        message: "Loading encrypted envelope...",
      });

      try {
        const result = await localSecureVault.unlockEntry(id, entryPassphrase, {
          signal: controller.signal,
          onProgress: (p) => {
            if (mountedRef.current && !controller.signal.aborted) {
              setUnlockProgress(p);
            }
          },
        });

        if (!mountedRef.current || controller.signal.aborted) return;

        blobManager.download(result.blob, result.fileName);
        setUnlockProgress(null);
        setOpenUnlockId(null);
        setEntryNotice(id, {
          type: "success",
          message: `Decrypted and downloaded as ${result.fileName} (${formatFileSize(
            result.size
          )}). The encrypted copy remains in the vault.`,
        });
      } catch (err) {
        if (!mountedRef.current) return;
        if (controller.signal.aborted || isAbortError(err)) {
          setEntryNotice(id, { type: "error", message: "Decryption cancelled." });
        } else {
          logger.error("Failed to unlock vault entry", {
            toolId: TOOL_ID,
            action: "unlockEntry",
            error: err,
          });
          setEntryNotice(id, { type: "error", message: formatError(err) });
        }
        setUnlockProgress(null);
      } finally {
        if (unlockAbortRef.current === controller) {
          unlockAbortRef.current = null;
        }
        if (mountedRef.current) {
          setUnlockingId(null);
        }
      }
    },
    [setEntryNotice]
  );

  const handleExport = useCallback(
    async (id: string) => {
      setExportingId(id);
      setEntryNotice(id, null);
      try {
        const exported = await localSecureVault.exportEncryptedEntry(id);
        blobManager.download(exported.blob, exported.fileName);
        if (!mountedRef.current) return;
        setEntryNotice(id, {
          type: "success",
          message: `Exported encrypted backup: ${exported.fileName} (${formatFileSize(
            exported.blob.size
          )}).`,
        });
      } catch (err) {
        logger.error("Failed to export vault entry backup", {
          toolId: TOOL_ID,
          action: "exportEncryptedEntry",
          error: err,
        });
        if (!mountedRef.current) return;
        setEntryNotice(id, { type: "error", message: formatError(err) });
      } finally {
        if (mountedRef.current) {
          setExportingId(null);
        }
      }
    },
    [setEntryNotice]
  );

  const handleToggleDeleteConfirm = useCallback((id: string) => {
    setOpenUnlockId((prev) => (prev === id ? null : prev));
    setConfirmDeleteId((prev) => (prev === id ? null : id));
  }, []);

  const handleCancelDelete = useCallback((id: string) => {
    setConfirmDeleteId((prev) => (prev === id ? null : prev));
  }, []);

  const handleConfirmDelete = useCallback(
    async (id: string) => {
      if (unlockingId === id) {
        unlockAbortRef.current?.abort();
        unlockAbortRef.current = null;
        setUnlockingId(null);
        setUnlockProgress(null);
      }
      setDeletingId(id);
      setVaultBanner(null);
      try {
        await localSecureVault.deleteEntry(id);
        if (!mountedRef.current) return;
        setConfirmDeleteId(null);
        setOpenUnlockId((prev) => (prev === id ? null : prev));
        setEntryNotice(id, null);
        setVaultBanner({
          type: "success",
          message: `Deleted encrypted entry ${id} from ${VAULT_DB_NAME}.`,
        });
        await loadEntries();
      } catch (err) {
        logger.error("Failed to delete vault entry", {
          toolId: TOOL_ID,
          action: "deleteEntry",
          error: err,
        });
        if (!mountedRef.current) return;
        setEntryNotice(id, { type: "error", message: formatError(err) });
      } finally {
        if (mountedRef.current) {
          setDeletingId(null);
        }
      }
    },
    [loadEntries, setEntryNotice, unlockingId]
  );

  const handleClearVault = useCallback(async () => {
    addAbortRef.current?.abort();
    addAbortRef.current = null;
    unlockAbortRef.current?.abort();
    unlockAbortRef.current = null;

    setIsClearingVault(true);
    setVaultBanner(null);
    try {
      await localSecureVault.clearAll();
      if (!mountedRef.current) return;
      setShowClearConfirm(false);
      setOpenUnlockId(null);
      setConfirmDeleteId(null);
      setUnlockingId(null);
      setUnlockProgress(null);
      setEntryNotices({});
      setVaultBanner({
        type: "success",
        message: `Cleared all entries from ${VAULT_DB_NAME}.`,
      });
      await loadEntries();
    } catch (err) {
      logger.error("Failed to clear entire vault", {
        toolId: TOOL_ID,
        action: "clearAll",
        error: err,
      });
      if (!mountedRef.current) return;
      setVaultBanner({ type: "error", message: formatError(err) });
    } finally {
      if (mountedRef.current) {
        setIsClearingVault(false);
      }
    }
  }, [loadEntries]);

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      {/* Honest Security & Storage Boundary Notice */}
      <div
        role="region"
        aria-label="Vault security and storage disclosures"
        className="min-w-0 max-w-full rounded-2xl border border-warning/30 bg-warning/10 p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ShieldAlert className="w-5 h-5 text-warning-text shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-bold text-warning-text">
            Important Security &amp; Browser Storage Notice
          </h2>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <PrivacyBadge message="Zero uploads — browser-only Web Crypto" />
            <Badge variant="neutral" size="sm">
              <HardDrive className="w-3.5 h-3.5 mr-1 shrink-0" aria-hidden="true" />
              {VAULT_DB_NAME} v{VAULT_DB_VERSION}
            </Badge>
          </div>
        </div>
        <ul className="space-y-1.5 text-xs sm:text-sm text-text leading-relaxed list-disc pl-5">
          <li>
            Stored in an isolated IndexedDB database (<code>{VAULT_DB_NAME}</code> v{VAULT_DB_VERSION}) —{" "}
            <strong>NOT</strong> touched by KaruviLab&apos;s 7-day cache cleanup, but <strong>wiped</strong> by
            Factory Reset, clearing browser site data, or closing incognito/private sessions.
          </li>
          <li>
            <strong>Only <code>.kvenc v1</code> AES-256-GCM encrypted blobs are stored</strong> — never plaintext
            files, original filenames, MIME types, or passphrases.
          </li>
          <li>
            <strong>Losing a passphrase makes that entry permanently unrecoverable.</strong> There is no reset or
            recovery key. Export encrypted <code>.kvenc</code> backups for important files.
          </li>
        </ul>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0 max-w-full">
        {/* Add Encrypted File Form */}
        <Card
          padding="none"
          className="lg:col-span-5 min-w-0 max-w-full p-4 sm:p-6 space-y-5 h-fit"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border pb-4 min-w-0">
            <div className="space-y-1 min-w-0">
              <h2 className="text-lg font-bold text-text flex items-center gap-2">
                <Lock className="w-5 h-5 text-accent-text shrink-0" aria-hidden="true" />
                <span>Add Encrypted File</span>
              </h2>
              <p className="text-xs text-text-3">
                Encrypted locally with AES-256-GCM &amp; PBKDF2-SHA256 ({KVENC_DEFAULT_ITERATIONS.toLocaleString()} iterations).
              </p>
            </div>
            {isEncrypting && <StatusBadge status="processing" label="Encrypting" />}
          </div>

          <form onSubmit={handleAddSubmit} className="space-y-4 min-w-0">
            {/* File Drop & Picker */}
            <div className="space-y-2 min-w-0">
              <span className="text-sm font-bold text-text-2 block">
                File to Encrypt (max {MAX_FILE_MB} MB)
              </span>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                  "min-w-0 max-w-full rounded-2xl border-2 border-dashed p-4 sm:p-5 text-center space-y-3 transition-colors",
                  isDragging
                    ? "border-primary bg-primary/10"
                    : "border-border bg-bg"
                )}
              >
                <Upload className="w-6 h-6 mx-auto text-accent-text" aria-hidden="true" />
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-text">
                    Drop a file here or choose from your device
                  </p>
                  <p className="text-xs text-text-3">
                    Original filename and MIME type are encrypted inside the payload.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  <label
                    htmlFor={fileInputId}
                    className="min-h-11 px-4 py-2 rounded-xl border border-border-strong bg-surface text-text text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-elevated focus-within:ring-2 focus-within:ring-border-focus cursor-pointer transition-colors"
                  >
                    <span>Choose File</span>
                    <input
                      ref={fileInputRef}
                      id={fileInputId}
                      type="file"
                      onChange={handleFileInputChange}
                      disabled={isEncrypting}
                      className="sr-only"
                    />
                  </label>
                  {selectedFile && !isEncrypting && (
                    <button
                      type="button"
                      onClick={handleClearFile}
                      className="min-h-11 px-3.5 py-2 rounded-xl border border-border bg-bg text-text-3 text-xs sm:text-sm font-semibold hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {selectedFile && (
                  <p className="text-xs font-mono text-text-2 break-all pt-1 min-w-0">
                    {selectedFile.name} ({formatFileSize(selectedFile.size)})
                  </p>
                )}
              </div>
            </div>

            {/* Optional Friendly Label */}
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label htmlFor={labelInputId} className="text-sm font-bold text-text-2">
                  Friendly Label <span className="font-normal text-text-3">(optional)</span>
                </label>
                <span className="text-xs text-text-3 tabular-nums">
                  {label.length}/{MAX_LABEL_LENGTH}
                </span>
              </div>
              <input
                id={labelInputId}
                type="text"
                maxLength={MAX_LABEL_LENGTH}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                disabled={isEncrypting}
                aria-describedby={labelWarningId}
                placeholder="e.g. Archive 2026-Q4"
                className="w-full min-w-0 min-h-11 px-3.5 py-2 rounded-input border border-border bg-bg text-sm text-text placeholder:text-text-3/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-60"
              />
              <p
                id={labelWarningId}
                className="text-xs text-warning-text flex items-start gap-1.5 leading-snug"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Warning: Label is stored as <strong>unencrypted metadata</strong> so the list stays readable. Do not put secrets or sensitive filenames here.
                </span>
              </p>
            </div>

            {/* Passphrase */}
            <div className="space-y-1.5 min-w-0">
              <label htmlFor={passphraseInputId} className="text-sm font-bold text-text-2 block">
                Passphrase
              </label>
              <div className="flex items-stretch gap-2 min-w-0">
                <input
                  id={passphraseInputId}
                  type={showAddPassphrase ? "text" : "password"}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  disabled={isEncrypting}
                  autoComplete="new-password"
                  placeholder="Enter a strong unique passphrase"
                  className="flex-1 min-w-0 min-h-11 px-3.5 py-2 rounded-input border border-border bg-bg text-sm text-text placeholder:text-text-3/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowAddPassphrase((prev) => !prev)}
                  aria-label={showAddPassphrase ? "Hide passphrases" : "Show passphrases"}
                  aria-pressed={showAddPassphrase}
                  className="min-h-11 min-w-11 px-2.5 rounded-input border border-border bg-bg text-text-2 hover:text-text inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
                >
                  {showAddPassphrase ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm Passphrase */}
            <div className="space-y-1.5 min-w-0">
              <label htmlFor={confirmInputId} className="text-sm font-bold text-text-2 block">
                Confirm Passphrase
              </label>
              <input
                id={confirmInputId}
                type={showAddPassphrase ? "text" : "password"}
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                disabled={isEncrypting}
                autoComplete="new-password"
                aria-invalid={passphraseMismatch}
                aria-describedby={passphraseMismatch ? confirmErrorId : undefined}
                placeholder="Re-enter the exact passphrase"
                className={cn(
                  "w-full min-w-0 min-h-11 px-3.5 py-2 rounded-input border bg-bg text-sm text-text placeholder:text-text-3/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-60",
                  passphraseMismatch ? "border-error" : "border-border"
                )}
              />
              {passphraseMismatch && (
                <p id={confirmErrorId} role="alert" className="text-xs font-semibold text-error">
                  Passphrases do not match.
                </p>
              )}
            </div>

            {/* Progress Bar (width only per E-002) */}
            {addProgress && isEncrypting && (
              <div aria-live="polite" className="space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs text-text-3 tabular-nums">
                  <span className="truncate">{addProgress.message}</span>
                  <span className="shrink-0">{addProgress.percent}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-bg border border-border overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, addProgress.percent))}%` }}
                    role="progressbar"
                    aria-label="Encryption progress"
                    aria-valuenow={addProgress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  />
                </div>
              </div>
            )}

            {/* Submit & Cancel */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={!canSubmitAdd}
                className="flex-1 min-w-0 min-h-11 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-primary-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
              >
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isEncrypting ? "Encrypting..." : "Encrypt & Save to Vault"}</span>
              </button>
              {isEncrypting && (
                <button
                  type="button"
                  onClick={handleCancelAdd}
                  className="min-h-11 px-4 py-2.5 rounded-xl border border-error/40 bg-error/10 text-error text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
                >
                  <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            {addError && (
              <div
                role="alert"
                className="min-w-0 rounded-xl border border-error/30 bg-error/10 p-3 text-xs sm:text-sm text-error flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-words min-w-0">{addError}</span>
              </div>
            )}

            {addSuccess && (
              <div
                role="status"
                aria-live="polite"
                className="min-w-0 rounded-xl border border-success/30 bg-success/10 p-3 text-xs sm:text-sm text-success flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-words min-w-0">{addSuccess}</span>
              </div>
            )}
          </form>
        </Card>

        {/* Stored Entries Panel */}
        <div className="lg:col-span-7 min-w-0 max-w-full space-y-6">
          <Card padding="none" className="min-w-0 max-w-full p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4 min-w-0">
              <div className="space-y-1 min-w-0">
                <h2 className="text-lg font-bold text-text flex items-center gap-2">
                  <HardDrive className="w-5 h-5 text-accent-text shrink-0" aria-hidden="true" />
                  <span>Stored Entries</span>
                </h2>
                <p className="text-xs text-text-3 tabular-nums">
                  {entries.length} {entries.length === 1 ? "entry" : "entries"} &middot;{" "}
                  {formatFileSize(totalEncryptedBytes)} encrypted total
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadEntries()}
                  disabled={isLoadingEntries || isClearingVault}
                  className="min-h-11 px-3.5 py-2 rounded-xl border border-border-strong bg-bg text-text text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
                >
                  <RefreshCw
                    className={cn("w-4 h-4 shrink-0", isLoadingEntries && "animate-spin")}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>

                {entries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm((prev) => !prev)}
                    aria-expanded={showClearConfirm}
                    disabled={isClearingVault || isEncrypting}
                    className="min-h-11 px-3.5 py-2 rounded-xl border border-error/30 bg-error/10 text-error text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-error/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Clear Entire Vault</span>
                  </button>
                )}
              </div>
            </div>

            {showClearConfirm && entries.length > 0 && (
              <div
                role="alert"
                className="min-w-0 rounded-2xl border border-error/40 bg-error/10 p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-bold text-error">
                      Permanently clear all {entries.length} encrypted{" "}
                      {entries.length === 1 ? "entry" : "entries"}?
                    </p>
                    <p className="text-xs sm:text-sm text-text leading-relaxed">
                      This empties the entire <code>{VAULT_DB_NAME}</code> database. Export{" "}
                      <code>.kvenc</code> backups first if you still need any stored files.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleClearVault()}
                    disabled={isClearingVault}
                    className="min-h-11 px-4 py-2 rounded-xl border border-error/50 bg-error/10 text-error text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-error/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isClearingVault ? "Clearing..." : "Confirm Clear Vault"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm(false)}
                    disabled={isClearingVault}
                    className="min-h-11 px-4 py-2 rounded-xl border border-border-strong bg-surface text-text text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {vaultBanner && (
              <div
                role={vaultBanner.type === "error" ? "alert" : "status"}
                aria-live={vaultBanner.type === "error" ? "assertive" : "polite"}
                className={cn(
                  "min-w-0 rounded-xl border p-3 text-xs sm:text-sm flex items-start gap-2",
                  vaultBanner.type === "success"
                    ? "border-success/30 bg-success/10 text-success"
                    : "border-error/30 bg-error/10 text-error"
                )}
              >
                {vaultBanner.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span className="break-words min-w-0">{vaultBanner.message}</span>
              </div>
            )}

            {vaultError && (
              <div
                role="alert"
                className="min-w-0 rounded-2xl border border-error/30 bg-error/10 p-4 space-y-3"
              >
                <p className="text-sm font-semibold text-error break-words">{vaultError}</p>
                <button
                  type="button"
                  onClick={() => void loadEntries()}
                  className="min-h-11 px-4 py-2 rounded-xl border border-error/40 bg-error/10 text-error text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {isLoadingEntries && entries.length === 0 ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-dashed border-border bg-bg p-6 text-center text-sm text-text-3"
              >
                Loading encrypted entries from {VAULT_DB_NAME}...
              </div>
            ) : entries.length === 0 && !vaultError ? (
              <div className="rounded-2xl border-2 border-dashed border-border bg-bg p-6 sm:p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-accent-text mx-auto flex items-center justify-center">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-text">Vault is empty</h3>
                  <p className="text-xs sm:text-sm text-text-3 max-w-md mx-auto">
                    Encrypt your first file on the left to store a sealed <code>.kvenc v1</code> blob locally in this browser.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 min-w-0">
                {entries.map((entry) => (
                  <VaultEntryCard
                    key={entry.id}
                    entry={entry}
                    isUnlockOpen={openUnlockId === entry.id}
                    isDeleteConfirmOpen={confirmDeleteId === entry.id}
                    isUnlocking={unlockingId === entry.id}
                    isExporting={exportingId === entry.id}
                    isDeleting={deletingId === entry.id}
                    unlockProgress={unlockingId === entry.id ? unlockProgress : null}
                    entryNotice={entryNotices[entry.id] ?? null}
                    onToggleUnlock={handleToggleUnlock}
                    onCancelUnlock={handleCancelUnlock}
                    onSubmitUnlock={handleSubmitUnlock}
                    onExport={handleExport}
                    onToggleDeleteConfirm={handleToggleDeleteConfirm}
                    onConfirmDelete={handleConfirmDelete}
                    onCancelDelete={handleCancelDelete}
                  />
                ))}
              </div>
            )}
          </Card>

          {/* Restore / Import Note */}
          <Card padding="none" className="min-w-0 max-w-full p-4 sm:p-6 space-y-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-accent-text flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2 min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-text">
                  Restore / Decrypt Exported Backups Anywhere
                </h2>
                <p className="text-xs sm:text-sm text-text-2 leading-relaxed">
                  Exported <code>.kvenc</code> backup files are standalone AES-256-GCM envelopes containing their
                  encrypted original filename and MIME type. You can decrypt them on any device or browser — even
                  without importing them back into this vault — using the <strong>Decrypt File</strong> tab in{" "}
                  <strong>AES Encrypt / Decrypt</strong>.
                </p>
                <p className="text-xs text-text-3">
                  Note: Direct re-import of <code>.kvenc</code> files into <code>{VAULT_DB_NAME}</code> is not
                  supported on this page yet.
                </p>
                <Link
                  href="/security-tools/aes-encrypt-decrypt/"
                  className="min-h-11 px-4 py-2 rounded-xl border border-border-strong bg-bg text-accent-text text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                >
                  <span>Open AES Encrypt / Decrypt</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
