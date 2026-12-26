"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  FileCode2,
  Binary,
  Download,
  Copy,
  Check,
  Trash2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  FileUp,
  Info,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import {
  encodeBytesToHex,
  decodeHexToBytes,
  HEX_MAX_WINDOW_BYTES,
} from "@/src/lib/hex-binary";
import { detectMagicSignature, bytesToHexUpper } from "@/src/lib/file-magic";
import { blobManager } from "@/src/lib/blob-manager";
import { copyToClipboard } from "@/src/lib/clipboard";
import { formatFileSize } from "@/src/lib/file-utils";
import { logger } from "@/src/lib/logger";

type ToolTab = "encode" | "decode";
type SeparatorMode = "none" | "space" | "colon";
type BytesPerLineMode = 0 | 16 | 32;

interface EncodeOptions {
  uppercase: boolean;
  separator: SeparatorMode;
  bytesPerLine: BytesPerLineMode;
}

interface EncodeResult {
  filename: string;
  downloadName: string;
  originalBytes: number;
  encodedBytes: number;
  chunks: string[];
  preview: string;
  isTruncated: boolean;
  options: EncodeOptions;
}

interface MagicMatch {
  mime: string;
  ext: string[];
  label: string;
}

interface DecodeResult {
  bytes: Uint8Array<ArrayBuffer>;
  byteLength: number;
  magic: MagicMatch | null;
  previewHex: string;
  sourceLabel: string;
}

const TOOL_ID = "hex-file-encoder";
const MAX_ENCODE_FILE_BYTES = 5 * 1024 * 1024; // 5 MiB (2x-3x expansion -> 10-15 MiB text)
const MAX_DECODE_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB text/hex input
const PREVIEW_CHAR_LIMIT = HEX_MAX_WINDOW_BYTES; // 64 KiB max rendered in DOM
const ENCODE_CHUNK_BYTES = HEX_MAX_WINDOW_BYTES; // Divisible by 16 and 32
const DECODE_DIRECT_LIMIT = 256 * 1024;
const DECODE_CHUNK_CHARS = 131_072; // Even count = 65,536 bytes per chunk

const SEPARATOR_OPTIONS: ReadonlyArray<{ id: SeparatorMode; label: string; value: string }> = [
  { id: "none", label: "None", value: "" },
  { id: "space", label: "Space", value: " " },
  { id: "colon", label: "Colon", value: ":" },
];

const BYTES_PER_LINE_OPTIONS: ReadonlyArray<{ id: BytesPerLineMode; label: string }> = [
  { id: 0, label: "Continuous" },
  { id: 16, label: "16 bytes" },
  { id: 32, label: "32 bytes" },
];

function getSeparatorChar(mode: SeparatorMode): string {
  if (mode === "space") return " ";
  if (mode === "colon") return ":";
  return "";
}

function sanitizeDownloadFilename(raw: string, fallback: string): string {
  const withoutPaths = raw.replace(/[/\\]/g, "_").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const strippedLeadingDots = withoutPaths.replace(/^\.+/, "");
  return strippedLeadingDots || fallback;
}

function deriveDecodedFilename(sourceFileName: string | null, magic: MagicMatch | null): string {
  if (sourceFileName) {
    const stripped = sourceFileName.replace(/\.hex\.txt$/i, "").replace(/\.hex$/i, "").replace(/\.txt$/i, "");
    const safeStem = sanitizeDownloadFilename(stripped, "decoded");
    if (safeStem.includes(".")) return safeStem;
    return magic?.ext[0] ? `${safeStem}.${magic.ext[0]}` : `${safeStem}.bin`;
  }
  return magic?.ext[0] ? `decoded.${magic.ext[0]}` : "decoded.bin";
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function createAbortError(): Error {
  const err = new Error("Operation cancelled");
  err.name = "AbortError";
  return err;
}

async function encodeFileChunked(
  file: File,
  options: EncodeOptions,
  signal: AbortSignal,
  onProgress: (percent: number) => void
): Promise<Omit<EncodeResult, "filename" | "downloadName" | "options">> {
  if (signal.aborted) throw createAbortError();
  const buffer = await file.arrayBuffer();
  if (signal.aborted) throw createAbortError();

  const bytes = new Uint8Array(buffer);
  const sepChar = getSeparatorChar(options.separator);
  const totalBytes = bytes.byteLength;

  if (totalBytes === 0) {
    onProgress(100);
    return {
      originalBytes: 0,
      encodedBytes: 0,
      chunks: [],
      preview: "",
      isTruncated: false,
    };
  }

  const chunks: string[] = [];
  let encodedBytes = 0;
  let preview = "";
  let isTruncated = false;

  const appendPreview = (segment: string) => {
    if (preview.length >= PREVIEW_CHAR_LIMIT) {
      isTruncated = true;
      return;
    }
    const remaining = PREVIEW_CHAR_LIMIT - preview.length;
    if (segment.length > remaining) {
      preview += segment.slice(0, remaining);
      isTruncated = true;
    } else {
      preview += segment;
    }
  };

  if (totalBytes <= ENCODE_CHUNK_BYTES) {
    const encoded = encodeBytesToHex(bytes, {
      uppercase: options.uppercase,
      separator: sepChar,
      bytesPerLine: options.bytesPerLine,
    });
    chunks.push(encoded);
    encodedBytes = encoded.length;
    appendPreview(encoded);
    onProgress(100);
  } else {
    for (let offset = 0; offset < totalBytes; offset += ENCODE_CHUNK_BYTES) {
      if (signal.aborted) throw createAbortError();
      const end = Math.min(offset + ENCODE_CHUNK_BYTES, totalBytes);
      const slice = bytes.subarray(offset, end);

      if (offset > 0) {
        const glue = options.bytesPerLine > 0 ? "\n" : sepChar;
        if (glue) {
          chunks.push(glue);
          encodedBytes += glue.length;
          appendPreview(glue);
        }
      }

      const encodedChunk = encodeBytesToHex(slice, {
        uppercase: options.uppercase,
        separator: sepChar,
        bytesPerLine: options.bytesPerLine,
      });
      chunks.push(encodedChunk);
      encodedBytes += encodedChunk.length;
      appendPreview(encodedChunk);

      onProgress(Math.round((end / totalBytes) * 100));
      if (end < totalBytes) {
        await yieldToMain();
      }
    }
  }

  return {
    originalBytes: totalBytes,
    encodedBytes,
    chunks,
    preview,
    isTruncated,
  };
}

async function decodeHexChunked(
  rawHex: string,
  signal: AbortSignal,
  onProgress: (percent: number) => void
): Promise<Uint8Array<ArrayBuffer>> {
  if (signal.aborted) throw createAbortError();

  if (rawHex.length <= DECODE_DIRECT_LIMIT) {
    const parsed = decodeHexToBytes(rawHex);
    onProgress(100);
    return new Uint8Array(parsed);
  }

  const stripped = rawHex.replace(/0x/gi, "").replace(/[\s:,\-_]/g, "");
  if (!stripped) {
    onProgress(100);
    return new Uint8Array(0);
  }

  // Match decodeHexToBytes() exact error order: odd-length check precedes char check.
  if (stripped.length % 2 !== 0) {
    decodeHexToBytes("0");
  }

  const out = new Uint8Array(stripped.length / 2);
  for (let pos = 0; pos < stripped.length; pos += DECODE_CHUNK_CHARS) {
    if (signal.aborted) throw createAbortError();
    const end = Math.min(pos + DECODE_CHUNK_CHARS, stripped.length);
    const decodedSlice = decodeHexToBytes(stripped.slice(pos, end));
    out.set(decodedSlice, pos / 2);
    onProgress(Math.round((end / stripped.length) * 100));
    if (end < stripped.length) {
      await yieldToMain();
    }
  }

  return out;
}

const WORKSPACE_TABS: Array<{ id: ToolTab; label: string; icon: React.ReactNode }> = [
  { id: "encode", label: "Encode File", icon: <FileCode2 className="w-4 h-4" aria-hidden="true" /> },
  { id: "decode", label: "Decode Hex", icon: <Binary className="w-4 h-4" aria-hidden="true" /> },
];

export default function HexFileEncoderClient() {
  const [activeTab, setActiveTab] = useState<ToolTab>("encode");

  // Encode state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uppercase, setUppercase] = useState(false);
  const [separator, setSeparator] = useState<SeparatorMode>("none");
  const [bytesPerLine, setBytesPerLine] = useState<BytesPerLineMode>(0);
  const [isEncoding, setIsEncoding] = useState(false);
  const [encodeProgress, setEncodeProgress] = useState(0);
  const [encodeError, setEncodeError] = useState<string | null>(null);
  const [encodeResult, setEncodeResult] = useState<EncodeResult | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  // Decode state
  const [hexInput, setHexInput] = useState("");
  const [uploadedHexFile, setUploadedHexFile] = useState<{ name: string; size: number } | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeProgress, setDecodeProgress] = useState(0);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [decodeResult, setDecodeResult] = useState<DecodeResult | null>(null);
  const [outputFilename, setOutputFilename] = useState("decoded.bin");
  const [filenameEdited, setFilenameEdited] = useState(false);

  const encodeAbortRef = useRef<AbortController | null>(null);
  const decodeAbortRef = useRef<AbortController | null>(null);
  const decodeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      encodeAbortRef.current?.abort();
      decodeAbortRef.current?.abort();
      if (decodeDebounceRef.current) clearTimeout(decodeDebounceRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const runEncode = useCallback(async (file: File, options: EncodeOptions) => {
    encodeAbortRef.current?.abort();
    const controller = new AbortController();
    encodeAbortRef.current = controller;

    setIsEncoding(true);
    setEncodeProgress(0);
    setEncodeError(null);
    setCopyState("idle");

    try {
      const encoded = await encodeFileChunked(file, options, controller.signal, (pct) => {
        if (!controller.signal.aborted) {
          setEncodeProgress(pct);
        }
      });

      if (controller.signal.aborted) return;

      const safeBase = sanitizeDownloadFilename(file.name, "output");
      setEncodeResult({
        filename: file.name,
        downloadName: `${safeBase}.hex.txt`,
        options,
        ...encoded,
      });
    } catch (err: unknown) {
      if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        return;
      }
      logger.error("Hex encoding failed", { toolId: TOOL_ID, action: "encode", error: err });
      setEncodeResult(null);
      setEncodeError(err instanceof Error ? err.message : "Failed to encode file to hexadecimal.");
    } finally {
      if (encodeAbortRef.current === controller) {
        encodeAbortRef.current = null;
        setIsEncoding(false);
      }
    }
  }, []);

  const handleEncodeFilesSelected = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (!file) return;

      encodeAbortRef.current?.abort();
      setCopyState("idle");

      if (file.size > MAX_ENCODE_FILE_BYTES) {
        setSelectedFile(null);
        setEncodeResult(null);
        setIsEncoding(false);
        setEncodeProgress(0);
        setEncodeError(
          `File "${file.name}" is ${formatFileSize(file.size)}, which exceeds the 5 MB browser cap. Hexadecimal encoding doubles raw byte size (2× expansion, or ~3× with separators), so larger files quickly exhaust tab memory. Use Binary Viewer for bounded inspection of bigger files.`
        );
        return;
      }

      setSelectedFile(file);
      void runEncode(file, { uppercase, separator, bytesPerLine });
    },
    [uppercase, separator, bytesPerLine, runEncode]
  );

  const handleUppercaseToggle = useCallback(
    (checked: boolean) => {
      setUppercase(checked);
      if (selectedFile) {
        void runEncode(selectedFile, { uppercase: checked, separator, bytesPerLine });
      }
    },
    [selectedFile, separator, bytesPerLine, runEncode]
  );

  const handleSeparatorChange = useCallback(
    (mode: SeparatorMode) => {
      setSeparator(mode);
      if (selectedFile) {
        void runEncode(selectedFile, { uppercase, separator: mode, bytesPerLine });
      }
    },
    [selectedFile, uppercase, bytesPerLine, runEncode]
  );

  const handleBytesPerLineChange = useCallback(
    (value: BytesPerLineMode) => {
      setBytesPerLine(value);
      if (selectedFile) {
        void runEncode(selectedFile, { uppercase, separator, bytesPerLine: value });
      }
    },
    [selectedFile, uppercase, separator, runEncode]
  );

  const handleCancelEncode = useCallback(() => {
    encodeAbortRef.current?.abort();
    encodeAbortRef.current = null;
    setIsEncoding(false);
    setEncodeProgress(0);
  }, []);

  const handleClearEncode = useCallback(() => {
    encodeAbortRef.current?.abort();
    encodeAbortRef.current = null;
    setSelectedFile(null);
    setEncodeResult(null);
    setEncodeError(null);
    setIsEncoding(false);
    setEncodeProgress(0);
    setCopyState("idle");
  }, []);

  const handleCopyFullHex = useCallback(async () => {
    if (!encodeResult || encodeResult.chunks.length === 0) return;
    const ok = await copyToClipboard(encodeResult.chunks.join(""));
    setCopyState(ok ? "copied" : "failed");
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopyState("idle");
    }, 2500);
  }, [encodeResult]);

  const handleDownloadHex = useCallback(() => {
    if (!encodeResult) return;
    const blob = new Blob(encodeResult.chunks, { type: "text/plain;charset=utf-8" });
    blobManager.download(blob, encodeResult.downloadName);
  }, [encodeResult]);

  const runDecodeText = useCallback(
    async (rawText: string, sourceFileName: string | null, preserveFilename: boolean) => {
      decodeAbortRef.current?.abort();

      if (!rawText.trim()) {
        setIsDecoding(false);
        setDecodeProgress(0);
        setDecodeError(null);
        setDecodeResult(null);
        return;
      }

      if (rawText.length > MAX_DECODE_FILE_BYTES) {
        setIsDecoding(false);
        setDecodeProgress(0);
        setDecodeResult(null);
        setDecodeError(
          `Input exceeds the 10 MB browser decode limit (${formatFileSize(rawText.length)}). Split the hex dump into smaller parts before decoding.`
        );
        return;
      }

      const controller = new AbortController();
      decodeAbortRef.current = controller;

      setIsDecoding(true);
      setDecodeProgress(0);
      setDecodeError(null);

      try {
        const bytes = await decodeHexChunked(rawText, controller.signal, (pct) => {
          if (!controller.signal.aborted) {
            setDecodeProgress(pct);
          }
        });

        if (controller.signal.aborted) return;

        if (bytes.byteLength === 0) {
          setDecodeResult(null);
          return;
        }

        const magic = detectMagicSignature(bytes);
        const previewHex = bytesToHexUpper(bytes.subarray(0, 16));
        setDecodeResult({
          bytes,
          byteLength: bytes.byteLength,
          magic,
          previewHex,
          sourceLabel: sourceFileName ?? "Pasted hex text",
        });

        if (!preserveFilename) {
          setOutputFilename(deriveDecodedFilename(sourceFileName, magic));
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        const message =
          err instanceof Error ? err.message : "Failed to decode hexadecimal input.";
        logger.warn("Hex decoding validation error", {
          toolId: TOOL_ID,
          action: "decode",
          error: err,
        });
        setDecodeResult(null);
        setDecodeError(message);
      } finally {
        if (decodeAbortRef.current === controller) {
          decodeAbortRef.current = null;
          setIsDecoding(false);
        }
      }
    },
    []
  );

  const handleHexInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      setHexInput(value);
      setUploadedHexFile(null);

      if (decodeDebounceRef.current) clearTimeout(decodeDebounceRef.current);
      decodeDebounceRef.current = setTimeout(() => {
        void runDecodeText(value, null, filenameEdited);
      }, 150);
    },
    [runDecodeText, filenameEdited]
  );

  const handleDecodeFilesSelected = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;

      if (decodeDebounceRef.current) clearTimeout(decodeDebounceRef.current);
      decodeAbortRef.current?.abort();

      if (file.size > MAX_DECODE_FILE_BYTES) {
        setUploadedHexFile(null);
        setDecodeResult(null);
        setIsDecoding(false);
        setDecodeProgress(0);
        setDecodeError(
          `File "${file.name}" is ${formatFileSize(file.size)}, exceeding the 10 MB decode cap. Split the hex file into smaller chunks before decoding.`
        );
        return;
      }

      const controller = new AbortController();
      decodeAbortRef.current = controller;
      setIsDecoding(true);
      setDecodeError(null);
      setDecodeProgress(0);

      try {
        const text = await file.text();
        if (controller.signal.aborted) return;

        setUploadedHexFile({ name: file.name, size: file.size });
        setHexInput(text.length <= PREVIEW_CHAR_LIMIT ? text : "");
        setFilenameEdited(false);
        await runDecodeText(text, file.name, false);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        logger.error("Failed reading hex upload", { toolId: TOOL_ID, action: "decode-read", error: err });
        setUploadedHexFile(null);
        setDecodeResult(null);
        setDecodeError(err instanceof Error ? err.message : "Failed to read the selected hex file.");
        setIsDecoding(false);
      }
    },
    [runDecodeText]
  );

  const handleManualDecode = useCallback(() => {
    if (decodeDebounceRef.current) clearTimeout(decodeDebounceRef.current);
    void runDecodeText(hexInput, uploadedHexFile?.name ?? null, filenameEdited);
  }, [hexInput, uploadedHexFile, filenameEdited, runDecodeText]);

  const handleCancelDecode = useCallback(() => {
    if (decodeDebounceRef.current) clearTimeout(decodeDebounceRef.current);
    decodeAbortRef.current?.abort();
    decodeAbortRef.current = null;
    setIsDecoding(false);
    setDecodeProgress(0);
  }, []);

  const handleClearDecode = useCallback(() => {
    if (decodeDebounceRef.current) clearTimeout(decodeDebounceRef.current);
    decodeAbortRef.current?.abort();
    decodeAbortRef.current = null;
    setHexInput("");
    setUploadedHexFile(null);
    setDecodeResult(null);
    setDecodeError(null);
    setIsDecoding(false);
    setDecodeProgress(0);
    setOutputFilename("decoded.bin");
    setFilenameEdited(false);
  }, []);

  const handleFilenameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFilenameEdited(true);
    setOutputFilename(e.target.value);
  }, []);

  const handleApplySuggestedExt = useCallback(() => {
    const ext = decodeResult?.magic?.ext[0];
    if (!ext) return;
    const base = sanitizeDownloadFilename(outputFilename, "decoded").replace(/\.[^.]+$/, "");
    setOutputFilename(`${base || "decoded"}.${ext}`);
    setFilenameEdited(true);
  }, [decodeResult, outputFilename]);

  const handleDownloadBinary = useCallback(() => {
    if (!decodeResult || decodeResult.byteLength === 0) return;
    const fallback = deriveDecodedFilename(uploadedHexFile?.name ?? null, decodeResult.magic);
    const safeFilename = sanitizeDownloadFilename(outputFilename, fallback);
    const mime = decodeResult.magic?.mime ?? "application/octet-stream";
    blobManager.download(new Blob([decodeResult.bytes], { type: mime }), safeFilename);
  }, [decodeResult, outputFilename, uploadedHexFile]);

  const handleTabChange = useCallback((tab: ToolTab) => {
    setActiveTab(tab);
  }, []);

  const handleReencode = useCallback(() => {
    if (selectedFile) {
      void runEncode(selectedFile, { uppercase, separator, bytesPerLine });
    }
  }, [selectedFile, uppercase, separator, bytesPerLine, runEncode]);

  const expansionRatio =
    encodeResult && encodeResult.originalBytes > 0
      ? `${(encodeResult.encodedBytes / encodeResult.originalBytes).toFixed(2)}×`
      : "—";

  const suggestedExt = decodeResult?.magic?.ext[0] ?? null;
  const currentExtMatchesSuggested =
    suggestedExt !== null &&
    outputFilename.trim().toLowerCase().endsWith(`.${suggestedExt.toLowerCase()}`);

  return (
    <div className="space-y-6 w-full min-w-0 max-w-full">
      <PrivacyBadge message="Local browser conversion — zero files leave your device" />

      <ToolWorkspace<ToolTab>
        layout="split"
        tabs={{
          options: WORKSPACE_TABS,
          activeId: activeTab,
          onChange: handleTabChange,
        }}
        input={
          activeTab === "encode" ? (
            <div className="space-y-4 min-w-0 max-w-full">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-text">1. Select Any Binary File</h2>
                <p className="text-xs text-text-2">
                  Max <strong>5 MB</strong>. Hexadecimal encoding doubles raw byte size (<strong>2× expansion</strong>, or ~3× with space/colon separators), so larger files are capped to prevent tab crashes.
                </p>
              </div>

              <DropZone
                onFilesSelected={handleEncodeFilesSelected}
                accept="*"
                multiple={false}
                maxSize={MAX_ENCODE_FILE_BYTES}
                title={selectedFile ? selectedFile.name : "Drop a binary file to encode"}
                description={
                  selectedFile
                    ? `${formatFileSize(selectedFile.size)} (${selectedFile.size.toLocaleString()} bytes) — drop another to replace`
                    : "Any file type up to 5 MB (processed locally)"
                }
                icon={<FileUp className="w-7 h-7" aria-hidden="true" />}
                className="p-4 sm:p-8"
              />

              {selectedFile && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-elevated border border-border min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-text truncate" title={selectedFile.name}>
                      {selectedFile.name}
                    </p>
                    <p className="text-tiny text-text-3 tabular-nums">
                      {formatFileSize(selectedFile.size)} ({selectedFile.size.toLocaleString()} B)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearEncode}
                    className="min-h-11 px-3.5 rounded-xl bg-error/10 border border-error/25 text-error text-xs font-semibold flex items-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 min-w-0 max-w-full">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-text">1. Paste Hex Text or Upload .hex / .txt</h2>
                <p className="text-xs text-text-2">
                  Accepts lowercase or uppercase digits, optional <code>0x</code> prefixes, whitespace, newlines, colons, commas, hyphens, and underscores. Upload cap: <strong>10 MB</strong>.
                </p>
              </div>

              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="hex-decode-textarea" className="text-sm font-bold text-text-2">
                    Hex Input
                  </label>
                  {(hexInput || uploadedHexFile || decodeError || decodeResult) && (
                    <button
                      type="button"
                      onClick={handleClearDecode}
                      className="min-h-11 px-3.5 rounded-xl bg-error/10 border border-error/25 text-error text-xs font-semibold flex items-center gap-1.5 hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>

                {uploadedHexFile && !hexInput ? (
                  <div className="p-4 rounded-xl bg-elevated border border-border flex items-start gap-2.5 min-w-0">
                    <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 text-xs space-y-1">
                      <p className="font-mono font-semibold text-text break-all">
                        Loaded file: {uploadedHexFile.name}
                      </p>
                      <p className="text-text-2 tabular-nums">
                        {formatFileSize(uploadedHexFile.size)} — too large to populate the text box without lagging your browser. Decoding ran directly from the file.
                      </p>
                    </div>
                  </div>
                ) : (
                  <textarea
                    id="hex-decode-textarea"
                    value={hexInput}
                    onChange={handleHexInputChange}
                    placeholder="Example: 89 50 4E 47 0D 0A 1A 0A"
                    spellCheck={false}
                    rows={8}
                    className="w-full min-w-0 max-w-full min-h-40 p-3 rounded-xl bg-bg border border-border text-xs sm:text-sm font-mono text-text placeholder:text-text-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus resize-y"
                  />
                )}
              </div>

              <DropZone
                onFilesSelected={handleDecodeFilesSelected}
                accept=".hex,.txt,text/plain"
                multiple={false}
                maxSize={MAX_DECODE_FILE_BYTES}
                title="Or drop a .hex / .txt file"
                description="Up to 10 MB, validated and decoded locally"
                icon={<FileUp className="w-7 h-7" aria-hidden="true" />}
                className="p-4 sm:p-6"
              />

              {(!uploadedHexFile || isDecoding) && (
                <div className="flex flex-wrap gap-2">
                  {!uploadedHexFile && (
                    <button
                      type="button"
                      onClick={handleManualDecode}
                      disabled={!hexInput.trim() || isDecoding}
                      className="min-h-11 px-4 rounded-xl bg-primary text-white text-sm font-bold flex items-center gap-2 hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Binary className="w-4 h-4" aria-hidden="true" />
                      Decode Hex
                    </button>
                  )}

                  {isDecoding && (
                    <button
                      type="button"
                      onClick={handleCancelDecode}
                      className="min-h-11 px-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm font-bold hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        }
        optionsPanel={
          activeTab === "encode" ? (
            <div className="space-y-4 min-w-0 max-w-full">
              <h2 className="text-base font-bold text-text">2. Format Options</h2>

              <label
                htmlFor="hex-uppercase-toggle"
                className="min-h-11 flex items-center justify-between gap-3 p-3 rounded-xl bg-bg border border-border cursor-pointer hover:border-primary/40"
              >
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-text">Uppercase</span>
                  <span className="block text-xs text-text-3">Use A–F instead of lowercase a–f</span>
                </div>
                <input
                  id="hex-uppercase-toggle"
                  type="checkbox"
                  checked={uppercase}
                  onChange={(e) => handleUppercaseToggle(e.target.checked)}
                  className="w-5 h-5 accent-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                />
              </label>

              <div className="space-y-2 min-w-0">
                <span className="block text-sm font-bold text-text-2">Separator</span>
                <div
                  className="grid grid-cols-3 gap-2 min-w-0"
                  role="group"
                  aria-label="Hex byte separator"
                >
                  {SEPARATOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={separator === opt.id}
                      onClick={() => handleSeparatorChange(opt.id)}
                      className={`min-h-11 px-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus min-w-0 truncate ${
                        separator === opt.id
                          ? "bg-primary/10 border-primary text-primary"
                          : "bg-bg border-border text-text-2 hover:border-primary/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 min-w-0">
                <span className="block text-sm font-bold text-text-2">Bytes per line</span>
                <div
                  className="grid grid-cols-3 gap-2 min-w-0"
                  role="group"
                  aria-label="Bytes per line"
                >
                  {BYTES_PER_LINE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={bytesPerLine === opt.id}
                      onClick={() => handleBytesPerLineChange(opt.id)}
                      className={`min-h-11 px-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus min-w-0 truncate ${
                        bytesPerLine === opt.id
                          ? "bg-primary/10 border-primary text-primary"
                          : "bg-bg border-border text-text-2 hover:border-primary/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedFile && !isEncoding && (
                <button
                  type="button"
                  onClick={handleReencode}
                  className="w-full min-h-11 px-4 rounded-xl bg-elevated border border-border text-sm font-semibold text-text flex items-center justify-center gap-2 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  Re-encode File
                </button>
              )}

              {isEncoding && (
                <button
                  type="button"
                  onClick={handleCancelEncode}
                  className="w-full min-h-11 px-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm font-bold hover:bg-error/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Cancel Encoding
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4 min-w-0 max-w-full">
              <h2 className="text-base font-bold text-text">2. Output Filename</h2>
              <div className="space-y-1.5 min-w-0">
                <label htmlFor="hex-decode-filename" className="text-sm font-bold text-text-2 block">
                  Custom Output Filename
                </label>
                <input
                  id="hex-decode-filename"
                  type="text"
                  value={outputFilename}
                  onChange={handleFilenameChange}
                  placeholder="decoded.bin"
                  className="w-full min-w-0 min-h-11 px-3 rounded-xl bg-bg border border-border text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                {suggestedExt && !currentExtMatchesSuggested && (
                  <button
                    type="button"
                    onClick={handleApplySuggestedExt}
                    className="min-h-11 px-3 rounded-xl bg-success/10 border border-success/25 text-success text-xs font-semibold hover:bg-success/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Use detected .{suggestedExt} extension
                  </button>
                )}
              </div>
              <p className="text-xs text-text-3">
                Directory separators and control characters are stripped before download. Hexadecimal is encoding, not encryption.
              </p>
            </div>
          )
        }
        output={
          activeTab === "encode" ? (
            <div className="space-y-4 min-w-0 max-w-full" aria-live="polite">
              <h2 className="text-base font-bold text-text">Hex Output</h2>

              {isEncoding && (
                <div className="p-4 rounded-xl bg-elevated border border-border space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-text tabular-nums">
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      Encoding file to hex...
                    </span>
                    <span>{encodeProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
                    <div
                      className="h-full w-full bg-primary origin-left transition-transform duration-150"
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, encodeProgress / 100))})` }}
                    />
                  </div>
                </div>
              )}

              {encodeError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2.5 min-w-0"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="min-w-0 break-words">{encodeError}</span>
                </div>
              )}

              {encodeResult && !isEncoding ? (
                <div className="space-y-4 min-w-0 max-w-full">
                  <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums min-w-0">
                    <div className="p-3 rounded-xl bg-bg border border-border min-w-0">
                      <dt className="text-text-3 font-bold uppercase">Original Size</dt>
                      <dd className="text-sm font-bold text-text mt-1 break-words">
                        {formatFileSize(encodeResult.originalBytes)}
                      </dd>
                      <dd className="text-tiny text-text-3">
                        {encodeResult.originalBytes.toLocaleString()} B
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-bg border border-border min-w-0">
                      <dt className="text-text-3 font-bold uppercase">Encoded Size</dt>
                      <dd className="text-sm font-bold text-text mt-1 break-words">
                        {formatFileSize(encodeResult.encodedBytes)}
                      </dd>
                      <dd className="text-tiny text-text-3">
                        {encodeResult.encodedBytes.toLocaleString()} B
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-bg border border-border min-w-0">
                      <dt className="text-text-3 font-bold uppercase">Expansion</dt>
                      <dd className="text-sm font-bold text-text mt-1">{expansionRatio}</dd>
                      <dd className="text-tiny text-text-3">
                        {encodeResult.options.separator === "none" ? "No sep" : encodeResult.options.separator}
                        {encodeResult.options.bytesPerLine > 0 ? ` · ${encodeResult.options.bytesPerLine}/line` : " · Continuous"}
                      </dd>
                    </div>
                  </dl>

                  {encodeResult.isTruncated && (
                    <div className="p-3 rounded-xl bg-warning/10 border border-warning/25 text-warning-text text-xs flex items-start gap-2 min-w-0">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="min-w-0">
                        Preview capped to the first <strong>64 KB</strong> ({PREVIEW_CHAR_LIMIT.toLocaleString()} characters) so large outputs stay responsive. Copy and Download export all{" "}
                        <strong>{encodeResult.encodedBytes.toLocaleString()} bytes</strong>.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadHex}
                      className="flex-1 min-h-11 px-4 rounded-xl bg-primary text-white text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Download {encodeResult.downloadName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyFullHex}
                      disabled={encodeResult.encodedBytes === 0}
                      className="min-h-11 px-4 rounded-xl bg-elevated border border-border text-text text-sm font-semibold flex items-center justify-center gap-2 hover:border-primary/40 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                    >
                      {copyState === "copied" ? (
                        <>
                          <Check className="w-4 h-4 text-success" aria-hidden="true" />
                          <span>Copied Full Hex</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" aria-hidden="true" />
                          <span>{copyState === "failed" ? "Copy Failed" : "Copy Full Hex"}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {copyState === "failed" && (
                    <p role="alert" className="text-xs text-warning-text bg-warning/10 border border-warning/25 rounded-xl p-2.5">
                      Clipboard access was blocked or output exceeded clipboard limits. Use Download instead.
                    </p>
                  )}

                  <div className="w-full max-w-full min-w-0 overflow-x-auto rounded-xl bg-bg border border-border p-3 max-h-96 overflow-y-auto">
                    {encodeResult.encodedBytes === 0 ? (
                      <p className="text-xs text-text-3 italic">
                        Empty file (0 bytes) — nothing to encode.
                      </p>
                    ) : (
                      <pre
                        className={`text-xs font-mono text-text leading-relaxed ${
                          encodeResult.options.bytesPerLine > 0
                            ? "whitespace-pre"
                            : "whitespace-pre-wrap break-all"
                        }`}
                      >
                        {encodeResult.preview}
                      </pre>
                    )}
                  </div>
                </div>
              ) : !isEncoding && !encodeError ? (
                <div className="min-h-56 border border-dashed border-border rounded-2xl p-4 sm:p-6 flex flex-col items-center justify-center text-center gap-2 text-sm text-text-2">
                  <FileCode2 className="w-8 h-8 text-text-3" aria-hidden="true" />
                  <p className="font-semibold text-text">No file encoded yet</p>
                  <p className="text-xs text-text-3 max-w-sm">
                    Select any file up to 5 MB to inspect its hexadecimal representation and download the full <code>.hex.txt</code> export.
                  </p>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4 min-w-0 max-w-full" aria-live="polite">
              <h2 className="text-base font-bold text-text">Decoded Binary Summary</h2>

              {isDecoding && (
                <div className="p-4 rounded-xl bg-elevated border border-border space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-text tabular-nums">
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      Validating &amp; decoding hex...
                    </span>
                    <span>{decodeProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
                    <div
                      className="h-full w-full bg-primary origin-left transition-transform duration-150"
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, decodeProgress / 100))})` }}
                    />
                  </div>
                </div>
              )}

              {decodeError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error/10 border border-error/25 text-error text-sm flex items-start gap-2.5 min-w-0"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="min-w-0 break-words">{decodeError}</span>
                </div>
              )}

              {decodeResult && !isDecoding ? (
                <div className="space-y-4 min-w-0 max-w-full">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums min-w-0">
                    <div className="p-3 rounded-xl bg-bg border border-border min-w-0">
                      <dt className="text-text-3 font-bold uppercase">Decoded Bytes</dt>
                      <dd className="text-sm font-bold text-text mt-1">
                        {formatFileSize(decodeResult.byteLength)}
                      </dd>
                      <dd className="text-tiny text-text-3">
                        {decodeResult.byteLength.toLocaleString()} bytes
                      </dd>
                    </div>
                    <div className="p-3 rounded-xl bg-bg border border-border min-w-0">
                      <dt className="text-text-3 font-bold uppercase">Source</dt>
                      <dd className="text-sm font-bold text-text mt-1 truncate" title={decodeResult.sourceLabel}>
                        {decodeResult.sourceLabel}
                      </dd>
                      <dd className="text-tiny text-text-3">
                        {decodeResult.magic?.mime ?? "application/octet-stream"}
                      </dd>
                    </div>
                  </dl>

                  {decodeResult.magic ? (
                    <div className="p-4 rounded-xl bg-success/10 border border-success/25 space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 text-success text-sm font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Magic Signature Detected</span>
                      </div>
                      <p className="text-sm font-semibold text-text break-words">
                        {decodeResult.magic.label}
                      </p>
                      <p className="text-xs text-text-2 font-mono break-all">
                        MIME: {decodeResult.magic.mime} · Extensions:{" "}
                        {decodeResult.magic.ext.map((ext) => `.${ext}`).join(", ")}
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-warning/10 border border-warning/25 space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-warning-text text-sm font-bold">
                        <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>No Known Magic Signature Matched</span>
                      </div>
                      <p className="text-xs text-text-2">
                        Plain text, raw binary payloads, or uncommon formats may not match a registered leading header. Output downloads as <code>application/octet-stream</code>.
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5 min-w-0">
                    <span className="text-xs font-bold uppercase text-text-3 block">
                      First {Math.min(16, decodeResult.byteLength)} Decoded Bytes
                    </span>
                    <div className="w-full max-w-full min-w-0 overflow-x-auto p-3 rounded-xl bg-bg border border-border">
                      <code className="text-xs font-mono text-text break-all">
                        {decodeResult.previewHex.match(/.{1,2}/g)?.join(" ") ?? decodeResult.previewHex}
                      </code>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadBinary}
                    className="w-full min-h-12 px-5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Download Binary ({sanitizeDownloadFilename(outputFilename, "decoded.bin")})
                    </span>
                  </button>
                </div>
              ) : !isDecoding && !decodeError ? (
                <div className="min-h-56 border border-dashed border-border rounded-2xl p-4 sm:p-6 flex flex-col items-center justify-center text-center gap-2 text-sm text-text-2">
                  <Binary className="w-8 h-8 text-text-3" aria-hidden="true" />
                  <p className="font-semibold text-text">Waiting for hex input</p>
                  <p className="text-xs text-text-3 max-w-sm">
                    Paste hexadecimal text or upload a <code>.hex</code> / <code>.txt</code> file up to 10 MB to validate bytes, inspect magic headers, and download the binary.
                  </p>
                </div>
              ) : null}
            </div>
          )
        }
      />
    </div>
  );
}
