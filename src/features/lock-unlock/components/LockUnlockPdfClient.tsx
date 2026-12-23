"use client";
import { useState, useRef, useId, useEffect, useCallback } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useToast } from "@/components/ui/Toast";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";
import { useWorkflowInput } from "@/src/lib/hooks/useWorkflowInput";
import { useWorkflowStore } from "@/src/store/useWorkflowStore";
import { formatError } from "@/src/lib/formatError";

export default function LockUnlockPdfClient() {
  const userId = useId();
  const ownerId = useId();
  const unlockId = useId();
  const { createUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"lock" | "unlock">("lock");
  const [password, setPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [unlockPassword, setUnlockPassword] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFile = useCallback(
    (files: FileList | File[] | null) => {
      const f = files instanceof FileList ? files[0] : files?.[0];
      if (!f) return;

      if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
        toast(`Invalid file type: ${f.name}. Only PDFs are allowed.`, "error");
        return;
      }
      if (f.size > 100 * 1024 * 1024) {
        toast(`File too large: ${f.name}. Maximum size is 100MB.`, "error");
        return;
      }
      setFile(f);
      setError("");
      setSuccess("");
    },
    [toast]
  );

  useWorkflowInput(handleFile);

  const inputClass =
    "w-full min-h-11 px-4 py-3 bg-bg border border-border rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors";

  const process = useCallback(async () => {
    if (!file) {
      setError("Please select a PDF file.");
      return;
    }

    if (mode === "lock") {
      setError(
        "PDF encryption is not supported by the current browser engine (pdf-lib 1.17.1 ignores password options on save). Export is disabled so unencrypted files are never labeled as locked."
      );
      return;
    }

    if (!unlockPassword) {
      setError("Please enter the PDF password.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setProcessing(true);
    setError("");
    setSuccess("");

    try {
      const { workerManager } = await import("@/src/workers/manager");
      const bytes = await file.arrayBuffer();

      const outBytes = await workerManager.unlockPdf(
        bytes,
        unlockPassword,
        undefined,
        controller.signal
      );

      if (controller.signal.aborted) {
        throw new Error("Task cancelled");
      }

      const blob = new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" });
      const name = file.name.replace(/\.pdf$/i, "") + "-unlocked.pdf";
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      useWorkflowStore
        .getState()
        .syncToolOutput("lock-unlock-pdf", [{ blob, name, type: "pdf" }]);
      setSuccess("PDF verified unencrypted and saved locally.");
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      if (message === "Task cancelled" || (e instanceof Error && e.name === "AbortError")) {
        setError("Operation cancelled.");
      } else if (message.toLowerCase().includes("encrypted")) {
        setError(
          "This PDF is encrypted, and the installed pdf-lib 1.17.1 engine does not support decrypting password-protected PDFs in the browser."
        );
      } else if (message.toLowerCase().includes("password")) {
        setError("Incorrect password. Please check and try again.");
      } else {
        setError(formatError(e));
      }
    } finally {
      setProcessing(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [createUrl, file, mode, unlockPassword]);

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      <div
        role="alert"
        className="p-4 bg-warning/10 border border-warning/30 rounded-2xl text-sm text-text-2 space-y-1"
      >
        <p className="font-bold text-warning">Engine Limitation Notice</p>
        <p>
          The installed browser PDF library (<code>pdf-lib</code> 1.17.1) does not support writing PDF encryption or decrypting password-locked PDFs. Lock export is disabled to prevent downloading unprotected files under a locked filename; for true AES-256 locking or password removal today, use a local CLI tool such as <code>qpdf</code>.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="PDF security mode">
        {(["lock", "unlock"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError("");
              setSuccess("");
            }}
            className={`min-h-11 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              mode === m
                ? "bg-blue text-white"
                : "bg-surface border border-border text-text-3 hover:border-blue hover:text-blue"
            }`}
          >
            {m === "lock" ? "Lock (Add Password)" : "Unlock (Remove Password)"}
          </button>
        ))}
      </div>

      <DropZone
        onFilesSelected={handleFile}
        accept=".pdf,application/pdf"
        title={file ? file.name : "Drop a PDF here or click to select"}
        description={
          file ? `${(file.size / 1024).toFixed(0)} KB` : "Supports standard PDF files"
        }
        icon={<div className="text-4xl" aria-hidden="true">{file ? "📄" : mode === "lock" ? "🔒" : "🔓"}</div>}
      />

      {file && (
        <p className="text-xs text-text-3 tabular-nums">
          Selected file: <span className="font-semibold text-text">{file.name}</span> ({(file.size / 1024).toFixed(0)} KB)
        </p>
      )}

      <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-4">
        {mode === "lock" ? (
          <>
            <div className="space-y-1">
              <label htmlFor={userId} className="block text-sm font-medium text-text">
                User Password (required to open the PDF)
              </label>
              <input
                id={userId}
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={ownerId} className="block text-sm font-medium text-text">
                Owner Password (optional — for permissions)
              </label>
              <input
                id={ownerId}
                type="password"
                className={inputClass}
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Leave blank to use user password"
              />
            </div>
            <p className="text-xs text-text-4">
              The owner password controls editing/printing permissions. Export is disabled until a browser encryption engine is integrated.
            </p>
          </>
        ) : (
          <div className="space-y-1">
            <label htmlFor={unlockId} className="block text-sm font-medium text-text">
              PDF Password
            </label>
            <input
              id={unlockId}
              type="password"
              className={inputClass}
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              placeholder="Enter the PDF password"
            />
            <p className="text-xs text-text-4">
              Note: Encrypted PDFs will report an engine limitation error because pdf-lib 1.17.1 cannot decrypt password-locked files.
            </p>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="p-4 bg-error/10 border border-error/25 rounded-xl text-error text-sm font-medium"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          aria-live="polite"
          className="p-4 bg-success/10 border border-success/25 rounded-xl text-success text-sm font-medium"
        >
          {success}
        </div>
      )}

      <div className="flex gap-4">
        <button
          type="button"
          onClick={process}
          disabled={!file || processing || mode === "lock"}
          className="flex-1 min-h-12 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:opacity-95 active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 shadow-lg shadow-blue/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2"
        >
          {processing
            ? "Processing…"
            : mode === "lock"
            ? "Lock PDF (Unsupported in pdf-lib)"
            : "Unlock PDF"}
        </button>
        {processing && (
          <button
            type="button"
            onClick={() => abortControllerRef.current?.abort()}
            className="min-h-12 px-6 py-4 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            Cancel
          </button>
        )}
      </div>

      <WorkflowSuggestions />
    </div>
  );
}
