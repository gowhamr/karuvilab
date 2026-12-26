"use client";

import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import { workerManager } from "@/src/workers/manager";
import { TaskProgress } from "@/src/workers/types";
import { FolderCheck, AlertCircle, RefreshCw, ShieldCheck, CheckCircle2, XCircle, Upload } from "lucide-react";
import { blobManager } from "@/src/lib/blob-manager";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { parseManifest, verifyManifestEntries, type IntegrityStatus } from "@/src/lib/integrity";

interface ManifestItem {
  path: string;
  size: number;
  hash: string;
}

const MANIFEST_ALGOS = ["MD5", "SHA-1", "SHA-224", "SHA-256", "SHA-384", "SHA-512", "SHA3-256", "SHA3-512", "BLAKE3"];

const STATUS_BADGE_CLASS: Record<IntegrityStatus, string> = {
  match: "bg-success/10 text-success border-success/20",
  mismatch: "bg-error/10 text-error border-error/20",
  missing: "bg-warning/10 text-warning border-warning/20",
  extra: "bg-blue/10 text-blue border-blue/20",
};

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

declare module 'react' {
  interface InputHTMLAttributes<T> extends HTMLAttributes<T> {
    webkitdirectory?: string | boolean;
    directory?: string | boolean;
  }
}

export default function DirectoryManifestClient() {
  const [mode, setMode] = useState<"generate" | "verify">("generate");
  const [algo, setAlgo] = useState<string>("SHA-256");
  const [encoding, setEncoding] = useState<'hex' | 'base64'>('hex');
  const [format, setFormat] = useState<'json' | 'csv' | 'sha256sum'>('json');
  const [items, setItems] = useState<ManifestItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<TaskProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [truncatedNotice, setTruncatedNotice] = useState<string | null>(null);

  // Verify mode state
  const [verifyManifestText, setVerifyManifestText] = useState("");
  const [actualVerifyItems, setActualVerifyItems] = useState<ManifestItem[]>([]);
  const [verifyFilter, setVerifyFilter] = useState<"all" | IntegrityStatus>("all");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const verifyFolderInputRef = useRef<HTMLInputElement>(null);
  const verifyManifestInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const cancelProcessing = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsProcessing(false);
    setProgress(null);
  }, []);

  const handleFolderSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setTruncatedNotice(null);
    if (mode === "generate") setItems([]);
    else setActualVerifyItems([]);

    const fileList: Array<{ path: string; file: File }> = [];
    const maxFiles = 500;
    const totalFound = files.length;
    const limit = Math.min(totalFound, maxFiles);

    try {
      for (let i = 0; i < limit; i++) {
        const file = files[i]!;
        const relativePath = file.webkitRelativePath || file.name;
        fileList.push({ path: relativePath, file });
      }
      fileList.sort((a, b) => a.path.localeCompare(b.path));

      const res = await workerManager.run('directoryHashManifest', [fileList, algo, encoding], {
        onProgress: setProgress,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;

      if (mode === "generate") setItems(res);
      else setActualVerifyItems(res);

      if (totalFound > maxFiles) {
        setTruncatedNotice(`Selected folder contains ${totalFound} files. Processed the first ${maxFiles} files.`);
      }
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.message === "Task cancelled")) return;
      setError(err instanceof Error ? err.message : 'Failed to hash directory contents');
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
        setProgress(null);
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      e.target.value = "";
    }
  }, [algo, encoding, mode]);

  const handleManifestFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setError("Manifest file exceeds 10 MB limit.");
      e.target.value = "";
      return;
    }
    try {
      const content = await f.text();
      setVerifyManifestText(content);
      setError(null);
    } catch {
      setError("Failed to read manifest file.");
    } finally {
      e.target.value = "";
    }
  }, []);

  const parsedManifest = useMemo(() => {
    if (!verifyManifestText.trim()) return null;
    return parseManifest(verifyManifestText, "auto");
  }, [verifyManifestText]);

  const verificationResult = useMemo(() => {
    if (mode !== "verify" || !parsedManifest || parsedManifest.entries.length === 0 || actualVerifyItems.length === 0) {
      return null;
    }
    return verifyManifestEntries(parsedManifest.entries, actualVerifyItems, encoding);
  }, [mode, parsedManifest, actualVerifyItems, encoding]);

  const filteredVerifyItems = useMemo(() => {
    if (!verificationResult) return [];
    if (verifyFilter === "all") return verificationResult.items;
    return verificationResult.items.filter((i) => i.status === verifyFilter);
  }, [verificationResult, verifyFilter]);

  const manifestText = useMemo(() => {
    if (items.length === 0) return '';
    if (format === 'json') {
      return JSON.stringify(items, null, 2);
    }
    if (format === 'csv') {
      const header = 'Path,Size (Bytes),Hash\n';
      const rows = items.map(i => `${escapeCsvCell(i.path)},${i.size},${escapeCsvCell(i.hash)}`).join('\n');
      return header + rows;
    }
    // sha256sum style (hash  path)
    return items.map(i => `${i.hash}  ${i.path}`).join('\n');
  }, [items, format]);

  const handleDownload = useCallback(() => {
    const text = manifestText;
    if (!text) return;
    const ext = format === 'json' ? 'json' : format === 'csv' ? 'csv' : 'txt';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    blobManager.download(blob, `directory-manifest.${ext}`);
  }, [manifestText, format]);

  const optionsPanel = (
    <div className="flex flex-wrap items-center gap-6">
      <div className="flex items-center gap-3">
        <label htmlFor="manifest-algo" className="text-sm font-semibold text-text">Algorithm:</label>
        <select
          id="manifest-algo"
          value={algo}
          onChange={(e) => setAlgo(e.target.value)}
          className="min-h-11 px-3 py-1.5 rounded-lg bg-surface border border-border text-sm font-medium focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
        >
          {MANIFEST_ALGOS.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3">
        <label htmlFor="manifest-encoding" className="text-sm font-semibold text-text">Encoding:</label>
        <select
          id="manifest-encoding"
          value={encoding}
          onChange={(e) => setEncoding(e.target.value as 'hex' | 'base64')}
          className="min-h-11 px-3 py-1.5 rounded-lg bg-surface border border-border text-sm font-medium focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
        >
          <option value="hex">Hex</option>
          <option value="base64">Base64</option>
        </select>
      </div>

      {mode === "generate" && (
        <div className="flex items-center gap-3">
          <label htmlFor="manifest-format" className="text-sm font-semibold text-text">Output Format:</label>
          <select
            id="manifest-format"
            value={format}
            onChange={(e) => setFormat(e.target.value as 'json' | 'csv' | 'sha256sum')}
            className="min-h-11 px-3 py-1.5 rounded-lg bg-surface border border-border text-sm font-medium focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          >
            <option value="json">JSON Manifest</option>
            <option value="csv">CSV Table</option>
            <option value="sha256sum">sha256sum standard</option>
          </select>
        </div>
      )}
    </div>
  );

  const inputPanel = (
    <div className="space-y-4">
      {mode === "generate" ? (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            webkitdirectory=""
            directory=""
            multiple
            className="hidden"
            onChange={handleFolderSelect}
            id="manifest-folder-input"
            aria-label="Select local directory"
          />
          <button
            id="manifest-select-folder-btn"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="w-full min-h-32 border-2 border-dashed border-border rounded-xl flex flex-col items-center justify-center gap-3 hover:bg-elevated transition text-text-muted hover:text-text cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-transparent focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          >
            <FolderCheck className="w-8 h-8" aria-hidden="true" />
            <span className="text-sm font-medium">Click to Select Directory</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="manifest-verify-textarea" className="text-sm font-semibold text-text">
                1. Paste or Load Expected Manifest (JSON, CSV, or sha256sum)
              </label>
              <div>
                <input
                  ref={verifyManifestInputRef}
                  type="file"
                  accept=".json,.csv,.txt,.sha256,.sha512,.md5"
                  className="hidden"
                  onChange={handleManifestFileUpload}
                  aria-label="Upload manifest file"
                />
                <button
                  type="button"
                  onClick={() => verifyManifestInputRef.current?.click()}
                  className="min-h-11 px-3 rounded-lg bg-surface border border-border text-xs font-semibold flex items-center gap-1.5 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Load Manifest File
                </button>
              </div>
            </div>
            <textarea
              id="manifest-verify-textarea"
              value={verifyManifestText}
              onChange={(e) => setVerifyManifestText(e.target.value)}
              rows={5}
              placeholder='Paste JSON array, CSV table, or "hash  path/to/file" lines...'
              className="w-full p-3 rounded-xl bg-bg border border-border font-mono text-xs resize-y focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            />
            {parsedManifest && (
              <p className="text-xs text-text-muted tabular-nums">
                Detected format: <strong className="uppercase">{parsedManifest.format}</strong> · {parsedManifest.entries.length} valid entr{parsedManifest.entries.length === 1 ? "y" : "ies"}
                {parsedManifest.errors.length > 0 ? ` · ${parsedManifest.errors.length} parse issue(s)` : ""}
              </p>
            )}
            {parsedManifest && parsedManifest.errors.length > 0 && (
              <ul role="alert" className="text-xs text-error bg-error/10 border border-error/20 rounded-xl p-3 space-y-1 list-disc pl-6">
                {parsedManifest.errors.slice(0, 5).map((errLine, idx) => (
                  <li key={idx}>{errLine}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-text">2. Select Local Folder to Verify</p>
            <input
              ref={verifyFolderInputRef}
              type="file"
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={handleFolderSelect}
              id="manifest-verify-folder-input"
              aria-label="Select local directory to verify"
            />
            <button
              id="manifest-verify-folder-btn"
              type="button"
              onClick={() => verifyFolderInputRef.current?.click()}
              disabled={isProcessing || !parsedManifest || parsedManifest.entries.length === 0}
              className="w-full min-h-28 border-2 border-dashed border-border rounded-xl flex flex-col items-center justify-center gap-2 hover:bg-elevated transition text-text-muted hover:text-text cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-transparent focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            >
              <ShieldCheck className="w-7 h-7" aria-hidden="true" />
              <span className="text-sm font-medium">
                {actualVerifyItems.length > 0
                  ? `Re-select Folder (${actualVerifyItems.length} files hashed)`
                  : "Select Folder to Verify Against Manifest"}
              </span>
            </button>
          </div>
        </div>
      )}

      {isProcessing && (
        <div aria-live="polite" className="p-4 rounded-xl bg-elevated border border-border flex items-center gap-3">
          <RefreshCw className="w-5 h-5 animate-spin text-primary shrink-0" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium tabular-nums truncate">{progress?.message || "Processing folder contents..."}</p>
            <div className="w-full bg-border rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-primary h-full w-full origin-left transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, (progress?.percent || 0) / 100))})` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={cancelProcessing}
            className="min-h-11 px-3 rounded-lg bg-error/10 text-error text-xs font-bold hover:bg-error/20 focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          >
            Cancel
          </button>
        </div>
      )}

      {truncatedNotice && (
        <div role="status" aria-live="polite" className="p-4 rounded-xl bg-warning/10 border border-warning/20 text-warning text-sm font-medium">
          {truncatedNotice}
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <p className="text-sm">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="min-h-11 px-3 text-xs underline rounded-md focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );

  const outputPanel = mode === "generate" ? (
    items.length > 0 ? (
      <ToolResultArea
        label={`Manifest (${items.length} ${items.length === 1 ? 'file' : 'files'} hashed using ${algo})`}
        value={manifestText}
        onDownload={handleDownload}
      />
    ) : null
  ) : verificationResult ? (
    <div className="space-y-4" aria-live="polite">
      <div className={`p-4 rounded-xl border flex items-start gap-3 ${
        verificationResult.summary.mismatch === 0 && verificationResult.summary.missing === 0
          ? "bg-success/10 border-success/25 text-success"
          : "bg-error/10 border-error/25 text-error"
      }`}>
        {verificationResult.summary.mismatch === 0 && verificationResult.summary.missing === 0 ? (
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="text-sm space-y-1">
          <p className="font-bold">
            {verificationResult.summary.mismatch === 0 && verificationResult.summary.missing === 0
              ? "All expected files verified intact"
              : "Integrity issues detected"}
          </p>
          <p className="text-xs opacity-90 tabular-nums">
            Match: {verificationResult.summary.match} · Mismatch: {verificationResult.summary.mismatch} · Missing: {verificationResult.summary.missing} · Extra: {verificationResult.summary.extra}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter verification results">
        {(["all", "match", "mismatch", "missing", "extra"] as const).map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={verifyFilter === status}
            onClick={() => setVerifyFilter(status)}
            className={`min-h-11 px-3 rounded-lg border text-xs font-bold uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-border-focus outline-none ${
              verifyFilter === status
                ? "bg-primary border-primary text-white"
                : "bg-surface border-border text-text-muted hover:text-text"
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto border border-border rounded-xl bg-surface">
        <table className="w-full text-xs text-left">
          <thead className="bg-elevated border-b border-border text-text-muted uppercase tracking-wider">
            <tr>
              <th className="p-3">Status</th>
              <th className="p-3">Path</th>
              <th className="p-3">Expected Hash</th>
              <th className="p-3">Actual Hash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {filteredVerifyItems.map((row) => (
              <tr key={row.path}>
                <td className="p-3 whitespace-nowrap">
                  <span className={`px-2 py-0.5 rounded border text-xs font-bold uppercase ${STATUS_BADGE_CLASS[row.status]}`}>
                    {row.status}
                  </span>
                </td>
                <td className="p-3 font-mono break-all min-w-[160px]">{row.path}</td>
                <td className="p-3 font-mono break-all text-text-muted">{row.expectedHash || "—"}</td>
                <td className="p-3 font-mono break-all text-text-muted">
                  {row.actualHash || "—"}
                  {row.sizeMismatch ? " (size differs)" : ""}
                </td>
              </tr>
            ))}
            {filteredVerifyItems.length === 0 && (
              <tr>
                <td colSpan={4} className="p-4 text-center text-text-muted italic">
                  No entries match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  ) : null;

  return (
    <ToolWorkspace
      tabs={{
        options: [
          { id: "generate", label: "Generate Manifest", icon: <FolderCheck className="w-4 h-4" /> },
          { id: "verify", label: "Verify Integrity", icon: <ShieldCheck className="w-4 h-4" /> },
        ],
        activeId: mode,
        onChange: (id) => {
          cancelProcessing();
          setError(null);
          setTruncatedNotice(null);
          setMode(id as "generate" | "verify");
        },
      }}
      optionsPanel={optionsPanel}
      input={inputPanel}
      output={outputPanel}
    />
  );
}
