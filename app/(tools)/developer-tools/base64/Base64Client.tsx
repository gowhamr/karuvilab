"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { b64EncodeUtf8, b64DecodeUtf8 } from "@/src/utils";
import { DropZone } from "@/components/ui/DropZone";
import { blobManager } from "@/src/lib/blob-manager";
import { detectMagicSignature } from "@/src/lib/file-magic";
import {
  encodeBytesToBase64,
  decodeBase64ToBytes,
  estimateQrFrames,
  QR_LARGE_TRANSFER_FRAME_WARNING,
} from "@/src/lib/qr-transfer";
import { useWorkflowStore } from "@/src/store/workflowStore";
import {
  Download,
  Loader2,
  AlertCircle,
  FileCode,
  QrCode,
  ScanLine,
  Upload,
  CheckCircle2,
} from "lucide-react";

function toBase64(text: string, urlSafe: boolean): string {
  try {
    const b64 = b64EncodeUtf8(text);
    return urlSafe ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "") : b64;
  } catch {
    throw new Error("Encoding failed");
  }
}

function fromBase64(b64: string): string {
  try {
    return b64DecodeUtf8(b64);
  } catch {
    throw new Error("Invalid Base64 input");
  }
}

function deriveDecodedMeta(bytes: Uint8Array, sourceFileName?: string): {
  filename: string;
  mime: string;
  detectedLabel: string | null;
} {
  const sig = detectMagicSignature(bytes);
  const mime = sig?.mime ?? "application/octet-stream";
  const ext = sig?.ext[0] ?? "bin";

  if (sourceFileName) {
    const stripped = sourceFileName.replace(/\.b64\.txt$|\.txt$|\.b64$/i, "");
    if (stripped && stripped !== sourceFileName) {
      const hasExt = /\.[a-z0-9]{1,8}$/i.test(stripped);
      return {
        filename: hasExt ? stripped : `${stripped}.${ext}`,
        mime,
        detectedLabel: sig?.label ?? null,
      };
    }
  }

  return {
    filename: `decoded.${ext}`,
    mime,
    detectedLabel: sig?.label ?? null,
  };
}

function formatBytes(byteLength: number): string {
  if (byteLength < 1024) return `${byteLength} B`;
  if (byteLength < 1024 * 1024) return `${(byteLength / 1024).toFixed(1)} KB`;
  return `${(byteLength / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Base64Client() {
  const router = useRouter();
  const [tab, setTab] = useState<"encode" | "decode">("encode");
  const [inputType, setInputType] = useState<"text" | "file">("text");

  // Text state (preserved unchanged)
  const [input, setInput] = useState("");
  const [urlSafe, setUrlSafe] = useState(false);

  // File encode state
  const [file, setFile] = useState<File | null>(null);
  const [fileEncodedOutput, setFileEncodedOutput] = useState("");
  const [fileEncodedName, setFileEncodedName] = useState("");

  // File decode state (supports BOTH pasted Base64 and dropped .txt/.b64 files)
  const [decodeB64Input, setDecodeB64Input] = useState("");
  const [decodeSourceName, setDecodeSourceName] = useState<string | undefined>(undefined);
  const [decodedFileResult, setDecodedFileResult] = useState<{
    blob: Blob;
    byteLength: number;
    detectedLabel: string | null;
  } | null>(null);
  const [outputFilename, setOutputFilename] = useState("decoded.bin");
  const [outputMime, setOutputMime] = useState("application/octet-stream");
  const [fromQrNotice, setFromQrNotice] = useState(false);

  const [fileError, setFileError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const runDecodeToFile = useCallback((rawB64: string, sourceName?: string) => {
    setFileError("");
    const trimmed = rawB64.trim();
    if (!trimmed) {
      setDecodedFileResult(null);
      setFileError("Paste a Base64 string or drop a .txt/.b64 file to decode.");
      return;
    }
    try {
      const bytes = decodeBase64ToBytes(trimmed);
      if (bytes.byteLength === 0) {
        setDecodedFileResult(null);
        setFileError("Decoded output is empty.");
        return;
      }
      const meta = deriveDecodedMeta(bytes, sourceName);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: meta.mime });
      setOutputFilename(meta.filename);
      setOutputMime(meta.mime);
      setDecodedFileResult({
        blob,
        byteLength: bytes.byteLength,
        detectedLabel: meta.detectedLabel,
      });
    } catch (err: unknown) {
      setDecodedFileResult(null);
      setFileError(err instanceof Error ? err.message : "Invalid Base64 input.");
    }
  }, []);

  // Consume payload handed off from QR Scanner ("Scan to File")
  useEffect(() => {
    const pending = useWorkflowStore.getState().consumePendingBase64Decode();
    if (pending && pending.data) {
      setTab("decode");
      setInputType("file");
      setDecodeB64Input(pending.data);
      setDecodeSourceName(pending.filename);
      setFromQrNotice(Boolean(pending.fromQr));
      try {
        const bytes = decodeBase64ToBytes(pending.data);
        const meta = deriveDecodedMeta(bytes, pending.filename);
        const finalMime = pending.mime || meta.mime;
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        setOutputFilename(pending.filename || meta.filename);
        setOutputMime(finalMime);
        setDecodedFileResult({
          blob: new Blob([copy], { type: finalMime }),
          byteLength: bytes.byteLength,
          detectedLabel: meta.detectedLabel,
        });
        setFileError("");
      } catch (err: unknown) {
        setDecodedFileResult(null);
        setFileError(err instanceof Error ? err.message : "Failed to decode transferred QR payload.");
      }
    }
  }, []);

  // Text Logic (preserved unchanged)
  const { output, error } = useMemo(() => {
    if (inputType !== "text" || !input) return { output: "", error: "" };
    if (input.length > 5 * 1024 * 1024) return { output: "", error: "Input text exceeds 5MB limit" };
    if (tab === "encode") {
      try {
        return { output: toBase64(input, urlSafe), error: "" };
      } catch (e: unknown) {
        return { output: "", error: e instanceof Error ? e.message : "Encoding failed" };
      }
    } else {
      try {
        return { output: fromBase64(input), error: "" };
      } catch (e: unknown) {
        return { output: "", error: e instanceof Error ? e.message : "Invalid Base64 input" };
      }
    }
  }, [input, tab, urlSafe, inputType]);

  const qrEstimate = useMemo(() => {
    if (tab !== "encode" || inputType !== "file" || !fileEncodedOutput) return null;
    return estimateQrFrames(fileEncodedOutput, "M");
  }, [tab, inputType, fileEncodedOutput]);

  const handleDownloadText = () => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/plain" });
    blobManager.download(blob, tab === "encode" ? "encoded.b64.txt" : "decoded.txt");
  };

  const handleDownloadEncodedFileText = () => {
    if (!fileEncodedOutput) return;
    const blob = new Blob([fileEncodedOutput], { type: "text/plain" });
    blobManager.download(blob, `${fileEncodedName || "encoded"}.b64.txt`);
  };

  const handleSendAsQr = () => {
    const payload = inputType === "file" && tab === "encode" ? fileEncodedOutput : output;
    if (!payload) return;
    useWorkflowStore.getState().setPendingQrData(payload);
    router.push("/utilities/qrcode/");
  };

  const encodeSelectedFile = useCallback(async (selected: File) => {
    setIsProcessing(true);
    setFileError("");
    setFileEncodedOutput("");
    try {
      const buffer = await selected.arrayBuffer();
      const b64 = encodeBytesToBase64(new Uint8Array(buffer), urlSafe);
      setFileEncodedOutput(b64);
      setFileEncodedName(selected.name);
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : "File encoding failed");
    } finally {
      setIsProcessing(false);
    }
  }, [urlSafe]);

  const handleEncodeFilesSelected = useCallback((files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setFileError("File exceeds 10MB limit");
      setFile(null);
      setFileEncodedOutput("");
      return;
    }
    setFile(f);
    void encodeSelectedFile(f);
  }, [encodeSelectedFile]);

  const handleDecodeFilesSelected = useCallback(async (files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setFileError("File exceeds 10MB limit");
      return;
    }
    setIsProcessing(true);
    setFileError("");
    setFromQrNotice(false);
    try {
      const text = await f.text();
      setFile(f);
      setDecodeSourceName(f.name);
      setDecodeB64Input(text);
      runDecodeToFile(text, f.name);
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : "Could not read selected file");
    } finally {
      setIsProcessing(false);
    }
  }, [runDecodeToFile]);

  const handleDecodedFileDownload = () => {
    if (!decodedFileResult) return;
    const safeName = outputFilename.trim() || "decoded.bin";
    const safeMime = outputMime.trim() || "application/octet-stream";
    const downloadBlob =
      safeMime !== decodedFileResult.blob.type
        ? new Blob([decodedFileResult.blob], { type: safeMime })
        : decodedFileResult.blob;
    blobManager.download(downloadBlob, safeName);
  };

  const resetFileState = () => {
    setFile(null);
    setFileEncodedOutput("");
    setFileEncodedName("");
    setDecodeB64Input("");
    setDecodeSourceName(undefined);
    setDecodedFileResult(null);
    setOutputFilename("decoded.bin");
    setOutputMime("application/octet-stream");
    setFromQrNotice(false);
    setFileError("");
  };

  return (
    <ToolWorkspace
      tabs={{
        activeId: tab,
        onChange: (t) => {
          setTab(t as "encode" | "decode");
          resetFileState();
          setInput("");
        },
        options: [
          { id: "encode", label: "Encode" },
          { id: "decode", label: "Decode" },
        ],
      }}
      optionsPanel={
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-text-2">Input mode</h2>
            <SegmentedControl
              options={[
                { id: "text", label: "Text" },
                { id: "file", label: "File" },
              ]}
              activeId={inputType}
              onChange={(id) => {
                setInputType(id as "text" | "file");
                setFileError("");
              }}
              aria-label="Input mode"
            />
          </div>

          <label className="flex items-center gap-3 min-h-11 cursor-pointer select-none group w-fit">
            <input
              type="checkbox"
              checked={urlSafe}
              onChange={(e) => {
                const next = e.target.checked;
                setUrlSafe(next);
                if (tab === "encode" && inputType === "file" && file) {
                  setFileEncodedOutput("");
                }
              }}
              className="sr-only peer"
            />
            <span
              aria-hidden="true"
              className={`w-6 h-6 rounded-sm border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-border-focus peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface ${urlSafe ? "bg-primary border-primary text-white" : "border-border-strong bg-bg"}`}
            >
              {urlSafe && (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </span>
            <div className="space-y-0.5">
              <span className="text-sm font-medium text-text">URL-safe Base64</span>
              <p className="text-xs text-text-muted">+→-, /→_, no padding</p>
            </div>
          </label>

          <div className="pt-2 border-t border-border">
            <Link
              href="/utilities/barcode-scanner/?mode=transfer"
              className="inline-flex w-full sm:w-auto min-h-11 items-center justify-center gap-2 px-4 py-2 bg-surface border border-border-strong rounded-btn text-sm font-medium text-text hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <ScanLine className="w-4 h-4 text-accent-text" aria-hidden="true" />
              <span>Scan QR to file</span>
            </Link>
          </div>
        </div>
      }
      input={
        inputType === "text" ? (
          <ToolInput
            label={tab === "encode" ? "Plain Text" : "Base64 Input"}
            value={input}
            onChange={setInput}
            placeholder={tab === "encode" ? "Enter text to encode..." : "Paste Base64 string..."}
            rows={6}
            mono
            description={tab === "encode" ? "UTF-8 Supported" : "Automatic Padding"}
          />
        ) : tab === "encode" ? (
          <div className="space-y-5">
            <DropZone
              onFilesSelected={handleEncodeFilesSelected}
              accept="*"
              title={file ? file.name : "Drop a file to encode"}
              description={file ? `${formatBytes(file.size)} — auto-encoded to Base64` : "Supports any file format (~33% size expansion, 10MB max)"}
              icon={<Upload className="w-8 h-8 text-accent-text" aria-hidden="true" />}
            />

            {fileError && (
              <div role="alert" className="p-4 bg-danger/10 border border-danger/25 rounded-card flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-danger-text shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm font-medium text-danger-text">{fileError}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => file && void encodeSelectedFile(file)}
              disabled={!file || isProcessing}
              className="w-full min-h-12 py-3 bg-primary hov:bg-primary-hover text-white font-medium text-sm rounded-btn active:scale-[0.985] transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus flex items-center justify-center gap-2 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Encoding file...</span>
                </>
              ) : (
                fileEncodedOutput ? "Re-encode file" : "Encode file"
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {fromQrNotice && (
              <div role="status" className="p-3.5 bg-success/10 border border-success/30 rounded-card flex items-center gap-2.5 text-sm text-text">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>Reassembled Base64 payload loaded from QR Scanner. Review filename and MIME type before downloading.</span>
              </div>
            )}

            <ToolInput
              label="Paste Base64 to decode as file"
              value={decodeB64Input}
              onChange={(val) => {
                setDecodeB64Input(val);
                setDecodeSourceName(undefined);
                setFromQrNotice(false);
                if (!val.trim()) {
                  setDecodedFileResult(null);
                  setFileError("");
                }
              }}
              placeholder="Paste standard or URL-safe Base64 payload..."
              rows={5}
              mono
              description="Whitespace ignored; padding restored automatically"
            />

            <DropZone
              onFilesSelected={(files) => void handleDecodeFilesSelected(files)}
              accept=".txt,.b64,text/plain"
              title={file ? file.name : "Or drop a .txt / .b64 file"}
              description={file ? `${formatBytes(file.size)}` : "Reads text into the Base64 field above"}
              icon={<FileCode className="w-7 h-7 text-accent-text" aria-hidden="true" />}
            />

            {fileError && (
              <div role="alert" className="p-4 bg-danger/10 border border-danger/25 rounded-card flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-danger-text shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm font-medium text-danger-text">{fileError}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => runDecodeToFile(decodeB64Input, decodeSourceName)}
              disabled={!decodeB64Input.trim() || isProcessing}
              className="w-full min-h-12 py-3 bg-primary hov:bg-primary-hover text-white font-medium text-sm rounded-btn active:scale-[0.985] transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus flex items-center justify-center gap-2 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Decoding...</span>
                </>
              ) : (
                "Decode to file"
              )}
            </button>
          </div>
        )
      }
      output={
        inputType === "text" ? (
          <ToolResultArea
            label={tab === "encode" ? "Base64 Output" : "Decoded Text"}
            value={output}
            error={error}
            onClear={() => setInput("")}
            onDownload={handleDownloadText}
            language={tab === "encode" ? "Base64" : "UTF-8"}
          />
        ) : tab === "encode" ? (
          <div className="flex flex-col gap-4 h-full">
            <ToolResultArea
              label="Base64 File Output"
              value={fileEncodedOutput}
              error={fileError}
              onClear={resetFileState}
              onDownload={handleDownloadEncodedFileText}
              language="Base64"
            />
            {fileEncodedOutput && qrEstimate && (
              <div className="p-4 bg-surface border border-border rounded-card flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-medium text-text tabular-nums">
                      {formatBytes(qrEstimate.bytes)} Base64 ·{" "}
                      {qrEstimate.isChunked
                        ? `${qrEstimate.frameCount} QR frames (ECC M)`
                        : "Fits in 1 QR code"}
                    </p>
                    <p className="text-xs text-text-muted">
                      Transfers locally in-browser to the QR generator with zero uploads.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendAsQr}
                    className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 bg-primary hov:bg-primary-hover text-white rounded-btn text-sm font-medium transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" aria-hidden="true" />
                    <span>Send as QR</span>
                  </button>
                </div>
                {qrEstimate.frameCount > QR_LARGE_TRANSFER_FRAME_WARNING && (
                  <p role="note" className="text-xs text-warning-text bg-warning/10 border border-warning/30 rounded-lg p-3">
                    Large transfer ({qrEstimate.frameCount} QR frames). Camera-based scanning works best for small files; consider switching QR ECC to Low (L) to reduce frame count.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : decodedFileResult ? (
          <div aria-live="polite" className="space-y-5 h-full flex flex-col justify-center">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 shrink-0 bg-success/10 border border-success/25 rounded-xl flex items-center justify-center">
                <FileCode className="w-6 h-6 text-success" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-semibold text-text text-base truncate">Ready to download</h2>
                <p className="text-xs text-text-muted tabular-nums">
                  {formatBytes(decodedFileResult.byteLength)}
                  {decodedFileResult.detectedLabel ? ` · Detected: ${decodedFileResult.detectedLabel}` : " · Type unknown (editable below)"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="b64-output-filename" className="text-xs font-medium text-text-2">
                  Filename
                </label>
                <input
                  id="b64-output-filename"
                  type="text"
                  value={outputFilename}
                  onChange={(e) => setOutputFilename(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 bg-bg-input border border-border rounded-input text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="b64-output-mime" className="text-xs font-medium text-text-2">
                  MIME type
                </label>
                <input
                  id="b64-output-mime"
                  type="text"
                  value={outputMime}
                  onChange={(e) => setOutputMime(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 bg-bg-input border border-border rounded-input text-sm font-mono text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleDecodedFileDownload}
              className="flex w-full sm:w-auto min-h-11 items-center justify-center gap-2 px-5 py-2.5 bg-success-bg text-white rounded-btn font-medium text-sm hov:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download file</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-text-muted text-sm font-medium text-center px-4">
            Paste Base64 or drop a .txt/.b64 file, then decode to download
          </div>
        )
      }
    />
  );
}
