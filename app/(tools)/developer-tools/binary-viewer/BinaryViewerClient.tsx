"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo, useId } from "react";
import {
  FileSearch,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Trash2,
  AlertCircle,
  Copy,
  Check,
  Crosshair,
  Binary,
  ShieldAlert,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { Badge } from "@/components/ui/Badge";
import { readBinaryWindow, type HexViewerRow, type HexViewerWindow } from "@/src/lib/hex-binary";
import {
  detectMagicSignature,
  MAGIC_HEADER_READ_BYTES,
  bytesToHexUpper,
} from "@/src/lib/file-magic";
import { formatFileSize } from "@/src/lib/file-utils";
import { copyToClipboard } from "@/src/lib/clipboard";
import { logger } from "@/src/lib/logger";
import { cn } from "@/src/lib/utils";

const WINDOW_SIZE_OPTIONS = [256, 1024, 4096, 16384] as const;
const BYTES_PER_ROW_OPTIONS = [8, 16] as const;
const DEFAULT_WINDOW_SIZE = 1024;
const DEFAULT_BYTES_PER_ROW = 16;

interface MagicInfo {
  mime: string;
  ext: string[];
  label: string;
}

interface SelectedByte {
  offset: number;
  value: number;
}

const ASCII_CONTROL_NAMES: Record<number, string> = {
  0x00: "NUL (Null)",
  0x07: "BEL (Bell)",
  0x08: "BS (Backspace)",
  0x09: "HT (Horizontal Tab)",
  0x0a: "LF (Line Feed)",
  0x0b: "VT (Vertical Tab)",
  0x0c: "FF (Form Feed)",
  0x0d: "CR (Carriage Return)",
  0x1b: "ESC (Escape)",
  0x20: "SP (Space)",
  0x7f: "DEL (Delete)",
};

function formatHexOffset(offset: number): string {
  return `0x${offset.toString(16).toUpperCase().padStart(8, "0")}`;
}

function formatSpacedHex(hex: string): string {
  const pairs = hex.match(/.{1,2}/g);
  return pairs ? pairs.join(" ") : "";
}

function describeByteChar(value: number): string {
  const named = ASCII_CONTROL_NAMES[value];
  if (named) return named;
  if (value >= 0x21 && value <= 0x7e) {
    return `'${String.fromCharCode(value)}' (Printable ASCII)`;
  }
  if (value < 0x20) {
    return `Control character (0x${value.toString(16).toUpperCase().padStart(2, "0")})`;
  }
  return "Non-ASCII / binary byte (>= 0x80)";
}

function parseOffsetInput(
  raw: string,
  fileSize: number
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "Enter a decimal offset (e.g., 1024) or hexadecimal offset (e.g., 0x400).",
    };
  }

  let parsed: number;
  if (/^0x/i.test(trimmed)) {
    if (!/^0x[0-9a-f]+$/i.test(trimmed)) {
      return {
        ok: false,
        error: "Invalid hex offset. Use digits 0–9 and A–F after 0x (e.g., 0x1A0).",
      };
    }
    parsed = Number.parseInt(trimmed.slice(2), 16);
  } else {
    if (!/^\d+$/.test(trimmed)) {
      return {
        ok: false,
        error: "Invalid offset. Enter a non-negative integer or a 0x-prefixed hex value.",
      };
    }
    parsed = Number.parseInt(trimmed, 10);
  }

  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return {
      ok: false,
      error: "Offset exceeds safe integer range.",
    };
  }

  if (fileSize === 0) {
    return { ok: true, value: 0 };
  }

  if (parsed >= fileSize) {
    const maxOffset = fileSize - 1;
    return {
      ok: false,
      error: `Offset exceeds file bounds (max ${maxOffset.toLocaleString()} / ${formatHexOffset(maxOffset)}).`,
    };
  }

  return { ok: true, value: parsed };
}

interface HexTableRowProps {
  row: HexViewerRow;
  bytesPerRow: number;
  selectedCol: number | null;
  onSelectByte: (offset: number, hexByte: string) => void;
}

const HexTableRow = React.memo(function HexTableRow({
  row,
  bytesPerRow,
  selectedCol,
  onSelectByte,
}: HexTableRowProps) {
  const isRowSelected = selectedCol !== null;
  const padCount = Math.max(0, bytesPerRow - row.hexBytes.length);

  return (
    <tr
      className={cn(
        "border-b border-border/50 last:border-b-0 transition-colors",
        isRowSelected ? "bg-surface-elevated/80" : "hov:bg-surface-elevated/40"
      )}
    >
      <th
        scope="row"
        className={cn(
          "sticky left-0 z-base py-1 px-2.5 text-left font-mono text-xs font-semibold tabular-nums whitespace-nowrap border-r border-border/60",
          isRowSelected ? "bg-surface-elevated text-accent-text" : "bg-bg text-text-3"
        )}
      >
        {row.offsetHex}
      </th>
      <td className="py-1 px-2 whitespace-nowrap">
        <div className="inline-flex items-center gap-0.5">
          {row.hexBytes.map((hexByte, colIdx) => {
            const byteOffset = row.offset + colIdx;
            const isSelected = selectedCol === colIdx;
            const groupGap = bytesPerRow === 16 && colIdx === 8;
            return (
              <React.Fragment key={colIdx}>
                {groupGap && (
                  <span aria-hidden="true" className="w-2 inline-block shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => onSelectByte(byteOffset, hexByte)}
                  aria-pressed={isSelected}
                  aria-label={`Offset ${formatHexOffset(byteOffset)}, hex ${hexByte}, decimal ${Number.parseInt(hexByte, 16)}`}
                  className={cn(
                    "min-w-7 min-h-7 px-1 rounded-xs font-mono text-xs tabular-nums transition-colors cursor-pointer",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    isSelected
                      ? "bg-primary/20 text-accent-text font-bold ring-1 ring-primary/50"
                      : hexByte === "00"
                        ? "text-text-4 hov:bg-surface-elevated hov:text-text"
                        : "text-text hov:bg-surface-elevated"
                  )}
                >
                  {hexByte}
                </button>
              </React.Fragment>
            );
          })}
          {padCount > 0 &&
            Array.from({ length: padCount }).map((_, idx) => {
              const colIdx = row.hexBytes.length + idx;
              const groupGap = bytesPerRow === 16 && colIdx === 8;
              return (
                <React.Fragment key={`pad-${idx}`}>
                  {groupGap && (
                    <span aria-hidden="true" className="w-2 inline-block shrink-0" />
                  )}
                  <span aria-hidden="true" className="min-w-7 min-h-7 inline-block" />
                </React.Fragment>
              );
            })}
        </div>
      </td>
      <td className="py-1 px-2.5 border-l border-border/60 font-mono text-xs whitespace-nowrap">
        <div className="inline-flex items-center">
          {row.ascii.split("").map((ch, colIdx) => {
            const isSelected = selectedCol === colIdx;
            return (
              <span
                key={colIdx}
                className={cn(
                  "inline-flex items-center justify-center w-3 min-h-7 rounded-xs",
                  isSelected
                    ? "bg-primary/20 text-accent-text font-bold ring-1 ring-primary/50"
                    : ch === "."
                      ? "text-text-4"
                      : "text-text-2"
                )}
              >
                {ch}
              </span>
            );
          })}
        </div>
      </td>
    </tr>
  );
});

export default function BinaryViewerClient() {
  const windowSizeId = useId();
  const bytesPerRowId = useId();
  const jumpOffsetId = useId();
  const jumpErrorId = useId();

  const [file, setFile] = useState<File | null>(null);
  const [magicInfo, setMagicInfo] = useState<MagicInfo | null>(null);
  const [headerHex, setHeaderHex] = useState<string>("");
  const [windowSize, setWindowSize] = useState<number>(DEFAULT_WINDOW_SIZE);
  const [bytesPerRow, setBytesPerRow] = useState<8 | 16>(DEFAULT_BYTES_PER_ROW);
  const [offset, setOffset] = useState<number>(0);
  const [viewerWindow, setViewerWindow] = useState<HexViewerWindow | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [jumpInput, setJumpInput] = useState<string>("");
  const [jumpError, setJumpError] = useState<string | null>(null);
  const [selectedByte, setSelectedByte] = useState<SelectedByte | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");

  const abortControllerRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadWindow = useCallback(
    async (
      targetFile: File,
      targetOffset: number,
      targetLength: number,
      targetBytesPerRow: 8 | 16,
      controller: AbortController
    ) => {
      setLoading(true);
      setError(null);

      try {
        const result = await readBinaryWindow(
          targetFile,
          targetOffset,
          targetLength,
          targetBytesPerRow
        );
        if (controller.signal.aborted) return;

        setViewerWindow(result);
        setOffset(result.offset);

        if (result.length === 0) {
          setLiveAnnouncement(`Loaded ${targetFile.name}, empty file (0 bytes).`);
        } else {
          const endByte = result.offset + result.length - 1;
          setLiveAnnouncement(
            `Showing bytes ${result.offset.toLocaleString()} to ${endByte.toLocaleString()} of ${result.totalSize.toLocaleString()}.`
          );
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        logger.error("Failed to read binary window", {
          toolId: "binary-viewer",
          action: "readBinaryWindow",
          error: err,
        });
        setError(
          err instanceof Error
            ? `Could not read file window: ${err.message}`
            : "Could not read the selected byte range from this file."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    []
  );

  const handleFileSelected = useCallback(
    async (files: File[]) => {
      const nextFile = files[0];
      if (!nextFile) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setFile(nextFile);
      setMagicInfo(null);
      setHeaderHex("");
      setOffset(0);
      setViewerWindow(null);
      setJumpInput("0x0");
      setJumpError(null);
      setSelectedByte(null);
      setError(null);
      setLoading(true);

      try {
        const headerLen = Math.min(MAGIC_HEADER_READ_BYTES, nextFile.size);
        const headerBuf =
          headerLen > 0 ? await nextFile.slice(0, headerLen).arrayBuffer() : new ArrayBuffer(0);
        if (controller.signal.aborted) return;

        const headerBytes = new Uint8Array(headerBuf);
        setMagicInfo(detectMagicSignature(headerBytes));
        setHeaderHex(bytesToHexUpper(headerBytes));

        await loadWindow(nextFile, 0, windowSize, bytesPerRow, controller);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        logger.error("Failed to inspect file header", {
          toolId: "binary-viewer",
          action: "detectMagicSignature",
          error: err,
        });
        setError(
          err instanceof Error
            ? `Could not inspect file header: ${err.message}`
            : "Could not read the leading bytes of this file."
        );
        setLoading(false);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [windowSize, bytesPerRow, loadWindow]
  );

  const triggerRead = useCallback(
    (nextOffset: number, nextLength: number, nextBytesPerRow: 8 | 16) => {
      if (!file) return;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      void loadWindow(file, nextOffset, nextLength, nextBytesPerRow, controller);
    },
    [file, loadWindow]
  );

  const handleWindowSizeChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const nextSize = Number(e.target.value);
      if (!Number.isFinite(nextSize)) return;
      setWindowSize(nextSize);
      if (file) {
        triggerRead(offset, nextSize, bytesPerRow);
      }
    },
    [file, offset, bytesPerRow, triggerRead]
  );

  const handleBytesPerRowChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const nextWidth = Number(e.target.value) === 8 ? 8 : 16;
      setBytesPerRow(nextWidth);
      if (file) {
        triggerRead(offset, windowSize, nextWidth);
      }
    },
    [file, offset, windowSize, triggerRead]
  );

  const handleJumpSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!file) return;
      const result = parseOffsetInput(jumpInput, file.size);
      if (!result.ok) {
        setJumpError(result.error);
        return;
      }
      setJumpError(null);
      triggerRead(result.value, windowSize, bytesPerRow);
    },
    [file, jumpInput, windowSize, bytesPerRow, triggerRead]
  );

  const handleJumpToStart = useCallback(() => {
    if (!file || offset === 0) return;
    setJumpError(null);
    setJumpInput("0x0");
    triggerRead(0, windowSize, bytesPerRow);
  }, [file, offset, windowSize, bytesPerRow, triggerRead]);

  const handleJumpPrev = useCallback(() => {
    if (!file || !viewerWindow?.hasPrev) return;
    const prevOffset = Math.max(0, offset - windowSize);
    setJumpError(null);
    setJumpInput(formatHexOffset(prevOffset));
    triggerRead(prevOffset, windowSize, bytesPerRow);
  }, [file, viewerWindow, offset, windowSize, bytesPerRow, triggerRead]);

  const handleJumpNext = useCallback(() => {
    if (!file || !viewerWindow?.hasNext) return;
    const nextOffset = offset + windowSize;
    if (nextOffset >= file.size) return;
    setJumpError(null);
    setJumpInput(formatHexOffset(nextOffset));
    triggerRead(nextOffset, windowSize, bytesPerRow);
  }, [file, viewerWindow, offset, windowSize, bytesPerRow, triggerRead]);

  const handleJumpToEnd = useCallback(() => {
    if (!file || !viewerWindow?.hasNext || file.size === 0) return;
    const lastPageOffset = Math.floor((file.size - 1) / windowSize) * windowSize;
    const safeLast = Math.max(0, lastPageOffset);
    setJumpError(null);
    setJumpInput(formatHexOffset(safeLast));
    triggerRead(safeLast, windowSize, bytesPerRow);
  }, [file, viewerWindow, windowSize, bytesPerRow, triggerRead]);

  const handleJumpToSelectedByte = useCallback(() => {
    if (!file || !selectedByte) return;
    const aligned = Math.floor(selectedByte.offset / windowSize) * windowSize;
    setJumpError(null);
    setJumpInput(formatHexOffset(aligned));
    triggerRead(aligned, windowSize, bytesPerRow);
  }, [file, selectedByte, windowSize, bytesPerRow, triggerRead]);

  const handleSelectByte = useCallback((byteOffset: number, hexByte: string) => {
    const value = Number.parseInt(hexByte, 16);
    if (!Number.isFinite(value)) return;
    setSelectedByte({ offset: byteOffset, value });
    setLiveAnnouncement(
      `Selected byte at ${formatHexOffset(byteOffset)}: decimal ${value}, hex 0x${hexByte}.`
    );
  }, []);

  const handleCopy = useCallback(async (field: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) {
      setError("Clipboard copy was blocked by your browser.");
      return;
    }
    setCopiedField(field);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedField(null);
      copyTimerRef.current = null;
    }, 1600);
  }, []);

  const handleClear = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setFile(null);
    setMagicInfo(null);
    setHeaderHex("");
    setOffset(0);
    setViewerWindow(null);
    setLoading(false);
    setError(null);
    setJumpInput("");
    setJumpError(null);
    setSelectedByte(null);
    setCopiedField(null);
    setLiveAnnouncement("File cleared.");
  }, []);

  const handleRetryRead = useCallback(() => {
    if (!file) return;
    triggerRead(offset, windowSize, bytesPerRow);
  }, [file, offset, windowSize, bytesPerRow, triggerRead]);

  const selectedInCurrentWindow = useMemo(() => {
    if (!selectedByte || !viewerWindow || viewerWindow.length === 0) return false;
    return (
      selectedByte.offset >= viewerWindow.offset &&
      selectedByte.offset < viewerWindow.offset + viewerWindow.length
    );
  }, [selectedByte, viewerWindow]);

  const rangeSummary = useMemo(() => {
    if (!viewerWindow) return "";
    if (viewerWindow.totalSize === 0) return "0 bytes (empty file)";
    if (viewerWindow.length === 0) return `0 bytes shown of ${viewerWindow.totalSize.toLocaleString()}`;
    const start = viewerWindow.offset;
    const end = viewerWindow.offset + viewerWindow.length - 1;
    return `${formatHexOffset(start)}–${formatHexOffset(end)} (${start.toLocaleString()}–${end.toLocaleString()} of ${viewerWindow.totalSize.toLocaleString()} B)`;
  }, [viewerWindow]);

  const headerSpacedHex = useMemo(() => formatSpacedHex(headerHex), [headerHex]);

  return (
    <div className="space-y-6 w-full min-w-0 max-w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <PrivacyBadge message="Multi-GB-safe windowed reads via Blob.slice() — zero uploads" />
        <Badge variant="neutral" size="sm">
          Read-Only Inspector
        </Badge>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </p>

      <ToolWorkspace
        layout="stacked"
        input={
          <div className="space-y-4 w-full min-w-0 max-w-full">
            <DropZone
              onFilesSelected={handleFileSelected}
              multiple={false}
              className="p-5 sm:p-8"
              title={file ? file.name : "Drop any file to inspect its raw bytes"}
              description={
                file
                  ? `${formatFileSize(file.size)} (${file.size.toLocaleString()} bytes) · Click or drop to switch files`
                  : "No file size cap — only the active window (256 B–16 KiB) and first 12 header bytes are read into RAM"
              }
              icon={<FileSearch className="w-8 h-8" aria-hidden="true" />}
            />

            {file && (
              <div className="space-y-4 min-w-0 max-w-full">
                {/* File summary & magic signature */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 min-w-0 max-w-full">
                  <div className="p-3.5 rounded-xl bg-surface-elevated border border-border min-w-0 max-w-full space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-3">
                      File Name
                    </p>
                    <p className="font-mono text-sm text-text break-all">{file.name}</p>
                    <p className="text-xs text-text-3 tabular-nums">
                      Reported type:{" "}
                      <span className="font-mono text-text-2">{file.type || "Not reported"}</span>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-elevated border border-border min-w-0 max-w-full space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-3">
                      Exact Size
                    </p>
                    <p className="font-mono text-sm font-bold text-text tabular-nums">
                      {formatFileSize(file.size)}
                    </p>
                    <p className="font-mono text-xs text-text-3 tabular-nums">
                      {file.size.toLocaleString()} bytes ({formatHexOffset(file.size)})
                    </p>
                  </div>

                  <div
                    className={cn(
                      "p-3.5 rounded-xl border min-w-0 max-w-full space-y-1.5 md:col-span-2 lg:col-span-1",
                      file.size === 0
                        ? "bg-warning/10 border-warning/30"
                        : magicInfo
                          ? "bg-success/10 border-success/25"
                          : "bg-warning/10 border-warning/30"
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      {file.size === 0 ? (
                        <HelpCircle className="w-4 h-4 text-warning-text shrink-0" aria-hidden="true" />
                      ) : magicInfo ? (
                        <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-warning-text shrink-0" aria-hidden="true" />
                      )}
                      <p className="text-xs font-semibold uppercase tracking-wider text-text-2">
                        Header Signature (First {MAGIC_HEADER_READ_BYTES} B)
                      </p>
                    </div>
                    {file.size === 0 ? (
                      <p className="text-sm font-semibold text-warning-text">
                        No signature (empty file)
                      </p>
                    ) : magicInfo ? (
                      <>
                        <p className="text-sm font-bold text-success">{magicInfo.label}</p>
                        <p className="font-mono text-xs text-text-2 break-all">
                          {magicInfo.mime} ({magicInfo.ext.map((e) => `.${e}`).join(", ")})
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-warning-text">
                          Unrecognized leading signature
                        </p>
                        <p className="text-xs text-text-2">
                          Common for plain text, CSV, or formats without a fixed header here.
                        </p>
                      </>
                    )}
                    {headerSpacedHex && (
                      <p className="font-mono text-xs text-text-3 tabular-nums break-all">
                        Header: {headerSpacedHex}
                      </p>
                    )}
                  </div>
                </div>

                {/* Controls toolbar */}
                <div className="flex flex-wrap items-end justify-between gap-3 pt-1 min-w-0 max-w-full">
                  <div className="flex flex-wrap items-end gap-3 min-w-0 max-w-full">
                    <div className="flex flex-col gap-1 min-w-0">
                      <label
                        htmlFor={windowSizeId}
                        className="text-xs font-semibold text-text-2"
                      >
                        Window Size
                      </label>
                      <select
                        id={windowSizeId}
                        value={windowSize}
                        onChange={handleWindowSizeChange}
                        className="min-h-11 px-3 rounded-xl bg-bg-input border border-border text-sm text-text font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        {WINDOW_SIZE_OPTIONS.map((size) => (
                          <option key={size} value={size}>
                            {size.toLocaleString()} bytes
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      <label
                        htmlFor={bytesPerRowId}
                        className="text-xs font-semibold text-text-2"
                      >
                        Bytes / Row
                      </label>
                      <select
                        id={bytesPerRowId}
                        value={bytesPerRow}
                        onChange={handleBytesPerRowChange}
                        className="min-h-11 px-3 rounded-xl bg-bg-input border border-border text-sm text-text font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        {BYTES_PER_ROW_OPTIONS.map((w) => (
                          <option key={w} value={w}>
                            {w} bytes
                          </option>
                        ))}
                      </select>
                    </div>

                    <form
                      onSubmit={handleJumpSubmit}
                      className="flex flex-wrap items-end gap-2 min-w-0 max-w-full"
                      noValidate
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <label
                          htmlFor={jumpOffsetId}
                          className="text-xs font-semibold text-text-2"
                        >
                          Jump to Offset (dec or 0x hex)
                        </label>
                        <input
                          id={jumpOffsetId}
                          type="text"
                          value={jumpInput}
                          onChange={(e) => {
                            setJumpInput(e.target.value);
                            if (jumpError) setJumpError(null);
                          }}
                          placeholder="0x400 or 1024"
                          aria-invalid={Boolean(jumpError)}
                          aria-describedby={jumpError ? jumpErrorId : undefined}
                          className="min-h-11 w-44 max-w-full px-3 rounded-xl bg-bg-input border border-border text-sm text-text font-mono tabular-nums placeholder:text-text-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="min-h-11 px-4 rounded-xl bg-primary text-light-text text-sm font-semibold inline-flex items-center gap-1.5 hov:bg-primary-hover disabled:opacity-50 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Jump
                      </button>
                    </form>
                  </div>

                  <button
                    type="button"
                    onClick={handleClear}
                    className="min-h-11 px-3.5 rounded-xl bg-error/10 text-error border border-error/25 text-xs font-bold inline-flex items-center gap-1.5 hov:bg-error/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Clear File
                  </button>
                </div>

                {jumpError && (
                  <p
                    id={jumpErrorId}
                    role="alert"
                    className="flex items-center gap-2 text-xs font-semibold text-error bg-error/10 border border-error/25 rounded-xl px-3 py-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{jumpError}</span>
                  </p>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-error bg-error/10 border border-error/25 rounded-xl px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="break-words">{error}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRetryRead}
                      className="min-h-11 px-3 rounded-lg bg-surface border border-border text-text text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        }
        output={
          file ? (
            <div className="space-y-4 w-full min-w-0 max-w-full">
              {/* Pagination bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full">
                <div className="space-y-0.5 min-w-0">
                  <h2 className="text-sm font-bold text-text flex items-center gap-1.5">
                    <Binary className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
                    <span>Hex &amp; ASCII View</span>
                  </h2>
                  <p className="font-mono text-xs text-text-3 tabular-nums break-all">
                    {loading ? "Reading slice..." : rangeSummary}
                  </p>
                </div>

                <nav aria-label="Binary window pagination" className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleJumpToStart}
                    disabled={loading || offset === 0}
                    aria-label="Go to start of file"
                    className="min-h-11 min-w-11 px-2.5 rounded-xl bg-surface-elevated border border-border text-text text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:pointer-events-none hov:bg-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <ChevronsLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Start</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleJumpPrev}
                    disabled={loading || !viewerWindow?.hasPrev}
                    aria-label="Previous window"
                    className="min-h-11 min-w-11 px-2.5 rounded-xl bg-surface-elevated border border-border text-text text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:pointer-events-none hov:bg-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleJumpNext}
                    disabled={loading || !viewerWindow?.hasNext}
                    aria-label="Next window"
                    className="min-h-11 min-w-11 px-2.5 rounded-xl bg-surface-elevated border border-border text-text text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:pointer-events-none hov:bg-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleJumpToEnd}
                    disabled={loading || !viewerWindow?.hasNext}
                    aria-label="Go to end of file"
                    className="min-h-11 min-w-11 px-2.5 rounded-xl bg-surface-elevated border border-border text-text text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:pointer-events-none hov:bg-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <span className="hidden sm:inline">End</span>
                    <ChevronsRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </nav>
              </div>

              {/* Selected byte inspector readout */}
              <div className="p-3.5 rounded-xl bg-surface-elevated border border-border min-w-0 max-w-full">
                {selectedByte ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 flex-1 min-w-0">
                      <div className="min-w-0">
                        <p className="text-xs text-text-3 font-semibold">Offset</p>
                        <p className="font-mono text-sm font-bold text-accent-text tabular-nums break-all">
                          {formatHexOffset(selectedByte.offset)}
                        </p>
                        <p className="font-mono text-xs text-text-3 tabular-nums">
                          {selectedByte.offset.toLocaleString()} dec
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-text-3 font-semibold">uint8 (Dec)</p>
                        <p className="font-mono text-sm font-bold text-text tabular-nums">
                          {selectedByte.value}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-text-3 font-semibold">uint8 (Hex)</p>
                        <p className="font-mono text-sm font-bold text-text tabular-nums">
                          0x{selectedByte.value.toString(16).toUpperCase().padStart(2, "0")}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-text-3 font-semibold">uint8 (Bin)</p>
                        <p className="font-mono text-sm font-bold text-text tabular-nums">
                          0b{selectedByte.value.toString(2).padStart(8, "0")}
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-2 lg:col-span-1 min-w-0">
                        <p className="text-xs text-text-3 font-semibold">ASCII / Role</p>
                        <p className="font-mono text-xs text-text-2 break-words">
                          {describeByteChar(selectedByte.value)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!selectedInCurrentWindow && (
                        <button
                          type="button"
                          onClick={handleJumpToSelectedByte}
                          className="min-h-11 px-3 rounded-xl bg-surface border border-border text-text text-xs font-semibold cursor-pointer hov:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        >
                          Jump to Byte
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            "byte",
                            `Offset ${formatHexOffset(selectedByte.offset)} (${selectedByte.offset}): uint8=${selectedByte.value}, hex=0x${selectedByte.value.toString(16).toUpperCase().padStart(2, "0")}, bin=0b${selectedByte.value.toString(2).padStart(8, "0")}, ${describeByteChar(selectedByte.value)}`
                          )
                        }
                        className="min-h-11 px-3 rounded-xl bg-surface border border-border text-text text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hov:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        {copiedField === "byte" ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Copy Byte</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-text-3">
                    Click any hex byte below to highlight its offset and inspect its{" "}
                    <span className="font-mono text-text-2">uint8</span> decimal, hexadecimal,
                    binary, and printable ASCII interpretation.
                  </p>
                )}
              </div>

              {/* Monospaced hex + ASCII table */}
              {viewerWindow && viewerWindow.totalSize === 0 ? (
                <div className="p-6 rounded-xl border border-border bg-bg text-center space-y-1">
                  <p className="text-sm font-semibold text-text">This file is empty (0 bytes).</p>
                  <p className="text-xs text-text-3">There are no bytes to render in this window.</p>
                </div>
              ) : (
                <div className="overflow-x-auto w-full max-w-full min-w-0 rounded-xl border border-border bg-bg">
                  <table className="w-max min-w-full border-collapse">
                    <caption className="sr-only">
                      Hexadecimal and ASCII dump for {file.name}, {rangeSummary}
                    </caption>
                    <thead>
                      <tr className="border-b border-border bg-surface-elevated">
                        <th
                          scope="col"
                          className="sticky left-0 z-base bg-surface-elevated py-2 px-2.5 text-left font-mono text-xs font-bold text-text-2 whitespace-nowrap border-r border-border/60"
                        >
                          Offset (Hex)
                        </th>
                        <th
                          scope="col"
                          className="py-2 px-2 text-left font-mono text-xs font-bold text-text-2 whitespace-nowrap"
                        >
                          <div className="inline-flex items-center gap-0.5">
                            {Array.from({ length: bytesPerRow }).map((_, colIdx) => {
                              const groupGap = bytesPerRow === 16 && colIdx === 8;
                              return (
                                <React.Fragment key={colIdx}>
                                  {groupGap && (
                                    <span aria-hidden="true" className="w-2 inline-block shrink-0" />
                                  )}
                                  <span className="min-w-7 inline-block text-center text-text-3 tabular-nums">
                                    {colIdx.toString(16).toUpperCase().padStart(2, "0")}
                                  </span>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </th>
                        <th
                          scope="col"
                          className="py-2 px-2.5 text-left font-mono text-xs font-bold text-text-2 whitespace-nowrap border-l border-border/60"
                        >
                          ASCII
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewerWindow?.rows.map((row) => {
                        const selectedCol =
                          selectedByte &&
                          selectedByte.offset >= row.offset &&
                          selectedByte.offset < row.offset + row.hexBytes.length
                            ? selectedByte.offset - row.offset
                            : null;
                        return (
                          <HexTableRow
                            key={row.offset}
                            row={row}
                            bytesPerRow={viewerWindow.bytesPerRow}
                            selectedCol={selectedCol}
                            onSelectByte={handleSelectByte}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-xs text-text-3">
                Note: Magic signature matching inspects only the first {MAGIC_HEADER_READ_BYTES}{" "}
                bytes and does not validate full container integrity. Non-printable bytes outside{" "}
                <span className="font-mono">0x20–0x7E</span> display as{" "}
                <span className="font-mono">.</span> in the ASCII column.
              </p>
            </div>
          ) : null
        }
      />
    </div>
  );
}
