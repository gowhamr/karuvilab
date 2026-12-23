"use client";

import { useState, useCallback, useRef, useMemo } from "react";
import { workerManager } from "@/src/workers/manager";
import { TaskProgress } from "@/src/workers/types";
import { FolderCheck, AlertCircle, RefreshCw } from "lucide-react";
import { blobManager } from "@/src/lib/blob-manager";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolResultArea } from "@/components/ui/ToolResultArea";

interface ManifestItem {
  path: string;
  size: number;
  hash: string;
}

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
  const [algo, setAlgo] = useState<string>("SHA-256");
  const [encoding, setEncoding] = useState<'hex' | 'base64'>('hex');
  const [format, setFormat] = useState<'json' | 'csv' | 'sha256sum'>('json');
  const [items, setItems] = useState<ManifestItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<TaskProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [truncatedNotice, setTruncatedNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFolderSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsProcessing(true);
    setError(null);
    setTruncatedNotice(null);
    setItems([]);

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
      });
      setItems(res);
      if (totalFound > maxFiles) {
        setTruncatedNotice(`Selected folder contains ${totalFound} files. Manifest includes the first ${maxFiles} files.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate directory manifest');
    } finally {
      setIsProcessing(false);
      setProgress(null);
      e.target.value = "";
    }
  }, [algo, encoding]);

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
          {["MD5", "SHA-1", "SHA-224", "SHA-256", "SHA-384", "SHA-512"].map((a) => (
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
    </div>
  );

  const inputPanel = (
    <div className="space-y-4">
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

      {isProcessing && (
        <div aria-live="polite" className="p-4 rounded-xl bg-elevated border border-border flex items-center gap-3">
          <RefreshCw className="w-5 h-5 animate-spin text-primary shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-sm font-medium tabular-nums">{progress?.message || "Processing folder contents..."}</p>
            <div className="w-full bg-border rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-primary h-full w-full origin-left transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, (progress?.percent || 0) / 100))})` }}
              />
            </div>
          </div>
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

  const outputPanel = items.length > 0 ? (
    <ToolResultArea
      label={`Manifest (${items.length} ${items.length === 1 ? 'file' : 'files'} hashed using ${algo})`}
      value={manifestText}
      onDownload={handleDownload}
    />
  ) : null;

  return (
    <ToolWorkspace
      optionsPanel={optionsPanel}
      input={inputPanel}
      output={outputPanel}
    />
  );
}
