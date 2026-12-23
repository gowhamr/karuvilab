"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { useObjectUrlManager } from "@/src/lib/hooks";

// Magic bytes → MIME type map (excluding RIFF container formats disambiguated separately)
const MAGIC_BYTES: { hex: string; mime: string; ext: string[] }[] = [
  { hex: "FFD8FF", mime: "image/jpeg", ext: ["jpg", "jpeg"] },
  { hex: "89504E47", mime: "image/png", ext: ["png"] },
  { hex: "47494638", mime: "image/gif", ext: ["gif"] },
  { hex: "25504446", mime: "application/pdf", ext: ["pdf"] },
  { hex: "504B0304", mime: "application/zip", ext: ["zip", "docx", "xlsx", "pptx", "odt", "apk"] },
  { hex: "1F8B08", mime: "application/gzip", ext: ["gz", "tgz"] },
  { hex: "D0CF11E0", mime: "application/msoffice", ext: ["doc", "xls", "ppt", "msi"] },
  { hex: "424D", mime: "image/bmp", ext: ["bmp"] },
  { hex: "49492A00", mime: "image/tiff", ext: ["tiff", "tif"] },
  { hex: "4D4D002A", mime: "image/tiff", ext: ["tiff", "tif"] },
  { hex: "494433", mime: "audio/mpeg", ext: ["mp3"] },
  { hex: "FFF3", mime: "audio/mpeg", ext: ["mp3"] },
  { hex: "FFFB", mime: "audio/mpeg", ext: ["mp3"] },
  { hex: "664C6143", mime: "audio/flac", ext: ["flac"] },
  { hex: "0000001866747970", mime: "video/mp4", ext: ["mp4", "m4v", "m4a"] },
  { hex: "0000002066747970", mime: "video/mp4", ext: ["mp4", "m4v", "m4a"] },
  { hex: "3C3F786D6C", mime: "image/svg+xml", ext: ["svg"] },
  { hex: "3C737667", mime: "image/svg+xml", ext: ["svg"] },
  { hex: "7B22", mime: "application/json", ext: ["json"] },
  { hex: "5B22", mime: "application/json", ext: ["json"] },
  { hex: "1A45DFA3", mime: "video/webm", ext: ["webm", "mkv"] },
  { hex: "4F676753", mime: "audio/ogg", ext: ["ogg", "oga", "ogv"] },
  { hex: "4D5A", mime: "application/x-msdownload", ext: ["exe", "dll"] },
  { hex: "7F454C46", mime: "application/x-executable", ext: ["elf", "bin"] },
  { hex: "2321", mime: "text/x-shellscript", ext: ["sh", "bash"] },
];

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0").toUpperCase()).join("");
}

function detectMime(bytes: Uint8Array): { mime: string; ext: string[] } | null {
  const hex = bytesToHex(bytes.slice(0, 8));
  if (hex.startsWith("52494646") && bytes.length >= 12) {
    const fourCc = String.fromCharCode(bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0);
    if (fourCc === "WEBP") return { mime: "image/webp", ext: ["webp"] };
    if (fourCc === "WAVE") return { mime: "audio/wav", ext: ["wav"] };
    if (fourCc === "AVI ") return { mime: "video/x-msvideo", ext: ["avi"] };
  }
  for (const entry of MAGIC_BYTES) {
    if (hex.startsWith(entry.hex)) return entry;
  }
  return null;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

interface Check {
  label: string;
  status: "valid" | "warning" | "error" | "info";
  value: string;
}

const STATUS_STYLES: Record<Check["status"], string> = {
  valid: "text-success bg-success/10 border-success/20",
  warning: "text-text bg-warning/15 border-warning/30",
  error: "text-error bg-error/10 border-error/20",
  info: "text-primary bg-primary/10 border-primary/20",
};
const STATUS_ICONS: Record<Check["status"], string> = {
  valid: "✓",
  warning: "!",
  error: "✗",
  info: "i",
};

interface FileInfo {
  name: string;
  size: number;
  type: string;
  lastModified: number;
  checks: Check[];
  imageInfo?: { width: number; height: number } | null;
}

export default function FileValidatorClient() {
  const [fileInfo, setFileInfo] = useState<FileInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { createUrl, revokeUrl } = useObjectUrlManager();

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFile = useCallback(async (file: File) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const checks: Check[] = [];

    try {
      // Read first 12 bytes for magic-byte + RIFF FourCC detection
      const headerBytes = await file.slice(0, 12).arrayBuffer();
      if (controller.signal.aborted) return;
      const detected = detectMime(new Uint8Array(headerBytes));

      const detectedMime = detected?.mime ?? null;
      const detectedExts = detected?.ext ?? [];

      if (detectedMime) {
        const mimeMatch = file.type ? file.type === detectedMime || detectedMime.includes(file.type.split("/")[0]!) : true;
        const extMatch = ext ? detectedExts.includes(ext) : true;
        if (extMatch && mimeMatch) {
          checks.push({ label: "File Signature", status: "valid", value: `Magic bytes match .${ext} — OK` });
        } else if (!extMatch) {
          checks.push({ label: "File Signature", status: "warning", value: `Magic bytes suggest ${detectedExts.join("/")} (${detectedMime}) but extension is .${ext}` });
        } else {
          checks.push({ label: "File Signature", status: "info", value: `Detected as ${detectedMime}` });
        }
      } else {
        checks.push({ label: "File Signature", status: "info", value: "No magic byte pattern recognized" });
      }

      if (file.type) {
        checks.push({ label: "MIME Type", status: "info", value: file.type });
      } else {
        checks.push({ label: "MIME Type", status: "warning", value: "No MIME type reported by browser" });
      }

      if (file.size === 0) {
        checks.push({ label: "File Size", status: "error", value: "File is empty (0 bytes)" });
      } else if (file.size > 100 * 1024 * 1024) {
        checks.push({ label: "File Size", status: "warning", value: `${formatBytes(file.size)} — Large file (>100MB)` });
      } else {
        checks.push({ label: "File Size", status: "valid", value: formatBytes(file.size) });
      }

      if (ext === "pdf" || file.type === "application/pdf") {
        try {
          const { PDFDocument } = await import("pdf-lib");
          const arrayBuf = await file.arrayBuffer();
          if (controller.signal.aborted) return;
          const pdfDoc = await PDFDocument.load(arrayBuf, { ignoreEncryption: true });
          const pageCount = pdfDoc.getPageCount();
          checks.push({ label: "PDF Pages", status: "info", value: `${pageCount} page${pageCount !== 1 ? "s" : ""}` });
        } catch {
          checks.push({ label: "PDF Pages", status: "warning", value: "Unable to count pages (PDF may be malformed or encrypted)" });
        }
      }

      let imageInfo: { width: number; height: number } | null = null;
      if (file.type.startsWith("image/")) {
        imageInfo = await new Promise(resolve => {
          const img = new Image();
          const url = createUrl(file);
          img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); revokeUrl(url); };
          img.onerror = () => { resolve(null); revokeUrl(url); };
          img.src = url;
        });
        if (controller.signal.aborted) return;
        if (imageInfo) {
          checks.push({ label: "Dimensions", status: "info", value: `${imageInfo.width} × ${imageInfo.height} px` });
        }
      }

      if (!ext) {
        checks.push({ label: "Extension", status: "warning", value: "File has no extension" });
      } else {
        checks.push({ label: "Extension", status: "valid", value: `.${ext}` });
      }

      try {
        if (file.size <= 50 * 1024 * 1024) {
          const { workerManager } = await import("@/src/workers/manager");
          const arrayBuf = await file.slice(0).arrayBuffer();
          const hash = await workerManager.generateFileHash(arrayBuf, "SHA-256", "hex", undefined, controller.signal);
          checks.push({ label: "SHA-256 Hash", status: "info", value: String(hash) });
        } else {
          checks.push({ label: "SHA-256 Hash", status: "info", value: "Skipped (>50 MB limit to protect browser memory)" });
        }
      } catch (err: unknown) {
        if (err instanceof Error && (err.name === "AbortError" || err.message === "Task cancelled")) return;
        checks.push({ label: "SHA-256 Hash", status: "warning", value: "Failed to compute hash" });
      }

      if (!controller.signal.aborted) {
        setFileInfo({
          name: file.name,
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
          checks,
          imageInfo,
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [createUrl, revokeUrl]);

  const inputContent = (
    <div className="space-y-4">
      <div className="text-sm font-bold text-text-2">File Input</div>
      <label
        htmlFor="file-validator-input"
        className="block bg-bg border-2 border-dashed border-border p-10 rounded-2xl text-center cursor-pointer hover:border-primary focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors"
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          const file = e.dataTransfer.files[0];
          if (file) void handleFile(file);
        }}
      >
        <input
          id="file-validator-input"
          ref={inputRef}
          type="file"
          className="sr-only"
          onChange={e => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
        <div className="text-4xl mb-3" aria-hidden="true">📁</div>
        <p className="text-text-2 font-medium">Drop a file here or <span className="text-primary underline">browse files</span></p>
        <p className="text-xs text-text-3 mt-1">Any file type — all signature checks and hashing run locally</p>
      </label>

      {loading && (
        <div role="status" aria-live="polite" className="text-center py-4 text-text-3 text-sm font-medium motion-safe:animate-pulse">
          Analyzing file…
        </div>
      )}
    </div>
  );

  const outputContent = (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div className="text-sm font-bold text-text-2">Analysis Results</div>
        {fileInfo && (
          <button
            type="button"
            onClick={() => {
              abortControllerRef.current?.abort();
              setFileInfo(null);
            }}
            className="min-h-11 px-3 text-xs font-bold text-text-3 hover:text-error uppercase tracking-widest transition-colors cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {!fileInfo && !loading && (
        <div className="flex-1 flex items-center justify-center text-text-3 border border-border border-dashed rounded-2xl bg-bg p-8 text-center min-h-[200px]">
          Select or drop a file to see its analysis results here.
        </div>
      )}

      {fileInfo && !loading && (
        <div className="space-y-4 flex-1">
          <div className="bg-bg border border-border p-5 rounded-2xl space-y-3">
            <h2 className="text-sm font-bold text-text-2">File Information</h2>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                { label: "Name", value: fileInfo.name },
                { label: "Size", value: formatBytes(fileInfo.size) },
                { label: "Type", value: fileInfo.type || "(unknown)" },
                { label: "Last Modified", value: new Date(fileInfo.lastModified).toLocaleString() },
              ].map(({ label, value }) => (
                <div key={label} className="bg-surface border border-border rounded-xl p-3">
                  <dt className="text-xs font-bold text-text-3 uppercase tracking-wider mb-1">{label}</dt>
                  <dd className="font-mono text-text break-all text-xs">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {fileInfo.imageInfo && (
            <div className="bg-bg border border-border p-5 rounded-2xl">
              <h2 className="text-sm font-bold text-text-2 mb-3">Image Preview Dimensions</h2>
              <dl className="grid grid-cols-2 gap-3">
                <div className="bg-surface border border-border rounded-xl p-3 text-center">
                  <dt className="text-xs font-bold text-text-3 mb-1">Width</dt>
                  <dd className="text-xl font-black text-text">{fileInfo.imageInfo.width}px</dd>
                </div>
                <div className="bg-surface border border-border rounded-xl p-3 text-center">
                  <dt className="text-xs font-bold text-text-3 mb-1">Height</dt>
                  <dd className="text-xl font-black text-text">{fileInfo.imageInfo.height}px</dd>
                </div>
              </dl>
            </div>
          )}

          <div className="bg-bg border border-border p-5 rounded-2xl space-y-3">
            <h2 className="text-sm font-bold text-text-2">Validation Checks</h2>
            <div className="space-y-2">
              {fileInfo.checks.map((check, i) => (
                <div key={i} className={`flex items-start gap-3 border rounded-xl p-3 text-sm ${STATUS_STYLES[check.status]}`}>
                  <span className="font-bold text-base w-5 text-center shrink-0" aria-hidden="true">{STATUS_ICONS[check.status]}</span>
                  <div>
                    <span className="font-bold">{check.label}: </span>
                    <span className="break-all">{check.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      layout="split"
      input={inputContent}
      output={outputContent}
    />
  );
}
