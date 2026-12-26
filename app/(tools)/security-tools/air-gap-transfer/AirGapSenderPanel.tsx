"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Play, Pause, ChevronLeft, ChevronRight, Upload, Trash2, Loader2, AlertTriangle, Copy, Check } from "lucide-react";
import QRCode from "qrcode";
import { encodeAirGapFrames, AIRGAP_DEFAULT_MAX_BYTES, type AirGapEncodeResult } from "@/src/lib/text-airgap";
import { workerManager } from "@/src/workers/manager";
import { logger } from "@/src/lib/logger";
import { copyToClipboard } from "@/src/lib/clipboard";

const FRAME_SIZE_PRESETS = [
  { bytes: 400, label: "400 B (~536 B64 chars) — Most reliable on phones" },
  { bytes: 900, label: "900 B (~1,200 B64 chars) — Recommended default" },
  { bytes: 1500, label: "1,500 B (~2,000 B64 chars) — Max ECC-M capacity" },
] as const;

const DEFAULT_INTERVAL_MS = 300;
const MAX_QR_DISPLAY_PX = 420;

export default function AirGapSenderPanel() {
  const [files, setFiles] = useState<File[]>([]);
  const [frameBytes, setFrameBytes] = useState<number>(900);
  const [intervalMs, setIntervalMs] = useState<number>(DEFAULT_INTERVAL_MS);
  const [encoded, setEncoded] = useState<AirGapEncodeResult | null>(null);
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Render active KVA1 frame to QR canvas at Error Correction Level M
  useEffect(() => {
    if (!encoded || !canvasRef.current) return;
    const payload = encoded.frames[frameIndex];
    if (!payload) return;

    let cancelled = false;
    QRCode.toCanvas(
      canvasRef.current,
      payload,
      {
        errorCorrectionLevel: "M",
        margin: 3,
        width: MAX_QR_DISPLAY_PX,
        color: { dark: "#000000", light: "#FFFFFF" },
      },
      (err) => {
        if (err && !cancelled) {
          logger.error("QR render error", { toolId: "air-gap-transfer", action: "renderQr", error: err });
          setError(`Failed to render QR frame: ${err.message}. Try a smaller frame size.`);
          setPlaying(false);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [encoded, frameIndex]);

  // Auto-advance QR sequence timer
  useEffect(() => {
    if (!playing || !encoded || encoded.frames.length <= 1) return;
    const id = window.setInterval(() => {
      setFrameIndex((prev) => {
        const next = prev + 1;
        if (next < encoded.frames.length) return next;
        if (loop) return 0;
        setPlaying(false);
        return prev;
      });
    }, Math.max(100, Math.min(2000, intervalMs)));
    return () => window.clearInterval(id);
  }, [encoded, intervalMs, loop, playing]);

  const handleFilesSelected = useCallback((fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFiles(Array.from(fileList));
    setEncoded(null);
    setFrameIndex(0);
    setPlaying(false);
    setError("");
  }, []);

  const handleGenerate = useCallback(async () => {
    if (files.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusy(true);
    setError("");
    setPlaying(false);
    setFrameIndex(0);

    try {
      let payloadBytes: Uint8Array;
      let fileName: string;
      let mimeType: string;

      if (files.length === 1) {
        const f = files[0]!;
        const buf = await f.arrayBuffer();
        if (controller.signal.aborted) return;
        payloadBytes = new Uint8Array(buf);
        fileName = f.name;
        mimeType = f.type || "application/octet-stream";
      } else {
        const entries: Record<string, Uint8Array> = {};
        for (const f of files) {
          const buf = await f.arrayBuffer();
          if (controller.signal.aborted) return;
          // Ensure unique flat keys inside bundle ZIP
          let key = f.name;
          let suffix = 1;
          while (Object.prototype.hasOwnProperty.call(entries, key)) {
            const dot = f.name.lastIndexOf(".");
            key = dot > 0 ? `${f.name.slice(0, dot)}-${suffix}${f.name.slice(dot)}` : `${f.name}-${suffix}`;
            suffix++;
          }
          entries[key] = new Uint8Array(buf);
        }
        const zipped = await workerManager.runZip(entries, undefined, controller.signal);
        if (controller.signal.aborted) return;
        payloadBytes = new Uint8Array(zipped);
        fileName = `airgap-bundle-${Date.now()}.zip`;
        mimeType = "application/zip";
      }

      if (payloadBytes.byteLength > AIRGAP_DEFAULT_MAX_BYTES) {
        throw new Error(
          `Prepared payload is ${(payloadBytes.byteLength / 1024).toFixed(1)} KiB, exceeding the 1,024 KiB optical QR transfer limit. Use Split & Join or encrypted file export for larger files.`
        );
      }

      const result = await encodeAirGapFrames(payloadBytes, {
        fileName,
        mimeType,
        encoding: "B64",
        framePayloadBytes: frameBytes,
        maxInputBytes: AIRGAP_DEFAULT_MAX_BYTES,
      });
      if (controller.signal.aborted) return;
      setEncoded(result);
      setFrameIndex(0);
    } catch (e: unknown) {
      const isAbort = e instanceof Error && (e.name === "AbortError" || e.message === "Task cancelled");
      if (!isAbort) {
        logger.error("Air-gap encode failed", { toolId: "air-gap-transfer", action: "encode", error: e });
        setError(e instanceof Error ? e.message : "Failed to prepare QR transfer frames.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }, [files, frameBytes]);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    setFiles([]);
    setEncoded(null);
    setFrameIndex(0);
    setPlaying(false);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const handleCopyFrames = useCallback(async () => {
    if (!encoded) return;
    const ok = await copyToClipboard(encoded.textBlock);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }, [encoded]);

  const totalFrames = encoded?.frames.length ?? 0;
  const estSeconds = encoded ? ((totalFrames * intervalMs) / 1000).toFixed(1) : "0.0";
  const isManifest = frameIndex === 0;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* File Selection & Encoding Settings */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text">1. Select File(s) to Send</h2>
            <p className="text-xs text-text-3 mt-0.5">
              Multiple files are zipped locally with <code>fflate</code> inside a Web Worker. Max 1 MiB total payload.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Choose File(s)</span>
            </button>
            {files.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear selected files"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-border bg-bg text-text-3 hover:text-error flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
          </div>
        </div>

        {files.length > 0 && (
          <div className="bg-bg border border-border rounded-xl p-3 text-xs space-y-1">
            <div className="font-semibold text-text">
              {files.length} file{files.length !== 1 ? "s" : ""} selected (
              {(files.reduce((s, f) => s + f.size, 0) / 1024).toFixed(1)} KiB raw
              {files.length > 1 ? " — will be ZIP-bundled" : ""})
            </div>
            <ul className="text-text-3 space-y-0.5 max-h-24 overflow-y-auto">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="truncate font-mono">
                  {f.name} ({(f.size / 1024).toFixed(1)} KiB)
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
          <label className="text-xs space-y-1.5">
            <span className="font-semibold text-text-2 block">Raw Bytes per QR Frame (ECC Level M)</span>
            <select
              value={frameBytes}
              onChange={(e) => {
                setFrameBytes(Number(e.target.value));
                setEncoded(null);
                setPlaying(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              {FRAME_SIZE_PRESETS.map((p) => (
                <option key={p.bytes} value={p.bytes}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs space-y-1.5">
            <span className="font-semibold text-text-2 flex justify-between">
              <span>Frame Interval</span>
              <span className="font-mono tabular-nums text-text-3">{intervalMs} ms/frame</span>
            </span>
            <input
              type="range"
              min={100}
              max={2000}
              step={50}
              value={intervalMs}
              onChange={(e) => setIntervalMs(Number(e.target.value))}
              className="w-full accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={files.length === 0 || busy}
            className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{busy ? "Encoding frames..." : "Generate QR Sequence"}</span>
          </button>
          <span className="text-xs text-text-3">
            Transfers are <strong>unencrypted</strong> KVA1 Base64 frames. Encrypt first with AES Encrypt/Decrypt if sending sensitive data.
          </span>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
          {error}
        </div>
      )}

      {/* QR Broadcast Display */}
      {encoded && (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-6 space-y-5">
          {encoded.warnings.map((w, i) => (
            <div key={i} className="p-3 rounded-xl bg-warning/10 border border-warning/20 text-xs text-text flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <span>{w}</span>
            </div>
          ))}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-bold text-text text-sm">
                Session <span className="font-mono text-primary">{encoded.sessionId}</span> ·{" "}
                {isManifest ? "Manifest Frame (0)" : `Data Frame ${frameIndex}`} of {encoded.manifest.totalFrames}
              </div>
              <div className="text-text-3 font-mono break-all">
                {encoded.manifest.name} · {(encoded.manifest.size / 1024).toFixed(1)} KiB · SHA-256{" "}
                {encoded.manifest.sha256.slice(0, 12)}… · ~{estSeconds}s/loop
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyFrames}
              className="min-h-[44px] px-3 rounded-xl border border-border bg-bg text-text text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copied ? "Copied KVA1" : "Copy Text Frames"}</span>
            </button>
          </div>

          <div className="flex justify-center">
            <div className="bg-white p-3 rounded-2xl border border-border shadow-sm max-w-full">
              <canvas
                ref={canvasRef}
                aria-label={`QR code frame ${frameIndex} of ${encoded.manifest.totalFrames}`}
                className="w-full max-w-[360px] h-auto block"
              />
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setFrameIndex((prev) => (prev - 1 + totalFrames) % totalFrames)}
              aria-label="Previous QR frame"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-border bg-bg text-text flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="min-h-[44px] px-6 rounded-xl bg-primary text-primary-foreground text-sm font-bold inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
              <span>{playing ? "Pause Sequence" : "Start Auto-Advance"}</span>
            </button>
            <button
              type="button"
              onClick={() => setFrameIndex((prev) => (prev + 1) % totalFrames)}
              aria-label="Next QR frame"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-border bg-bg text-text flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-2 min-h-[44px] px-2 cursor-pointer">
              <input
                type="checkbox"
                checked={loop}
                onChange={(e) => setLoop(e.target.checked)}
                className="rounded border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              <span>Loop</span>
            </label>
          </div>

          <div className="space-y-1">
            <label htmlFor="qr-frame-scrubber" className="sr-only">
              Jump to QR frame
            </label>
            <input
              id="qr-frame-scrubber"
              type="range"
              min={0}
              max={Math.max(0, totalFrames - 1)}
              value={frameIndex}
              onChange={(e) => {
                setPlaying(false);
                setFrameIndex(Number(e.target.value));
              }}
              className="w-full accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
            />
            <div className="flex justify-between text-[11px] font-mono text-text-3">
              <span>0 (Manifest)</span>
              <span>
                Frame {frameIndex} / {encoded.manifest.totalFrames}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
