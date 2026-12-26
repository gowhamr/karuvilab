"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Camera, CameraOff, Download, RotateCcw, ShieldCheck, FileArchive, ClipboardPaste, AlertTriangle } from "lucide-react";
import { AirGapReassembler, type AirGapFinalResult, type AirGapReassemblyStatus } from "@/src/lib/text-airgap";
import { extractZipWithLimits, inspectZipEntries, type ZipInspectResult } from "@/src/lib/archive-security";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { logger } from "@/src/lib/logger";

const SCAN_INTERVAL_MS = 110;

const EMPTY_STATUS: AirGapReassemblyStatus = {
  sessionId: null,
  hasManifest: false,
  totalFrames: 0,
  receivedDataFrames: 0,
  missingSeqs: [],
  complete: false,
  progressPercent: 0,
};

export default function AirGapReceiverPanel() {
  const [cameraActive, setCameraActive] = useState(false);
  const [status, setStatus] = useState<AirGapReassemblyStatus>(EMPTY_STATUS);
  const [stats, setStats] = useState({ accepted: 0, duplicates: 0, rejected: 0 });
  const [lastMsg, setLastMsg] = useState("");
  const [error, setError] = useState("");
  const [finalResult, setFinalResult] = useState<AirGapFinalResult | null>(null);
  const [finalUrl, setFinalUrl] = useState("");
  const [zipInspect, setZipInspect] = useState<ZipInspectResult | null>(null);
  const [extractedFiles, setExtractedFiles] = useState<{ path: string; size: number; url: string }[]>([]);
  const [pasteText, setPasteText] = useState("");

  const reassemblerRef = useRef<AirGapReassembler>(new AirGapReassembler());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef<number>(0);
  const finalizingRef = useRef<boolean>(false);

  const { createUrl, revokeUrl } = useObjectUrlManager();

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const tryFinalizeIfComplete = useCallback(async () => {
    const current = reassemblerRef.current.getStatus();
    setStatus(current);
    if (!current.complete || finalizingRef.current) return;

    finalizingRef.current = true;
    stopCamera();
    try {
      const result = await reassemblerRef.current.finalize();
      if (finalUrl) revokeUrl(finalUrl);
      const url = createUrl(result.blob);
      setFinalResult(result);
      setFinalUrl(url);
      setLastMsg(`Verified SHA-256 (${result.sha256.slice(0, 12)}…) — ready to download.`);

      // If payload is a ZIP bundle, safely inspect & offer individual extracted files
      const isZip =
        result.mimeType === "application/zip" ||
        result.fileName.toLowerCase().endsWith(".zip") ||
        (result.bytes.byteLength >= 4 &&
          result.bytes[0] === 0x50 &&
          result.bytes[1] === 0x4b &&
          result.bytes[2] === 0x03 &&
          result.bytes[3] === 0x04);
      if (isZip) {
        const info = inspectZipEntries(result.bytes);
        setZipInspect(info);
        if (!info.hasEncryptedEntries && !info.hasUnsafeEntries) {
          const extracted = extractZipWithLimits(result.bytes);
          setExtractedFiles((prev) => {
            prev.forEach((f) => revokeUrl(f.url));
            return extracted.files.map((f) => {
              const copy = new ArrayBuffer(f.data.byteLength);
              new Uint8Array(copy).set(f.data);
              return {
                path: f.path,
                size: f.size,
                url: createUrl(new Blob([copy], { type: "application/octet-stream" })),
              };
            });
          });
        }
      }
    } catch (e: unknown) {
      logger.error("Air-gap finalize failed", { toolId: "air-gap-transfer", action: "finalize", error: e });
      setError(e instanceof Error ? e.message : "Failed to verify reassembled file.");
    } finally {
      finalizingRef.current = false;
    }
  }, [createUrl, finalUrl, revokeUrl, stopCamera]);

  const ingestFrameText = useCallback(
    (raw: string) => {
      const res = reassemblerRef.current.addFrame(raw);
      setStats((prev) => ({
        accepted: prev.accepted + (res.status === "accepted" ? 1 : 0),
        duplicates: prev.duplicates + (res.status === "duplicate" ? 1 : 0),
        rejected: prev.rejected + (res.status !== "accepted" && res.status !== "duplicate" ? 1 : 0),
      }));
      if (res.status === "accepted" || res.status === "crc_mismatch" || res.status === "session_mismatch") {
        setLastMsg(res.message);
      }
      void tryFinalizeIfComplete();
    },
    [tryFinalizeIfComplete]
  );

  const startCamera = useCallback(async () => {
    setError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera access (getUserMedia) is unavailable in this browser or context. Use HTTPS or paste KVA1 text frames below.");
      return;
    }

    try {
      const [{ default: jsQR }, stream] = await Promise.all([
        import("jsqr"),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        }),
      ]);

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      await video.play();
      setCameraActive(true);

      const scanLoop = (now: number) => {
        if (!streamRef.current) return;
        if (now - lastScanRef.current >= SCAN_INTERVAL_MS && video.readyState >= video.HAVE_CURRENT_DATA) {
          lastScanRef.current = now;
          const canvas = canvasRef.current;
          if (canvas && video.videoWidth > 0 && video.videoHeight > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: "dontInvert",
              });
              if (code?.data) {
                ingestFrameText(code.data);
              }
            }
          }
        }
        rafRef.current = window.requestAnimationFrame(scanLoop);
      };

      rafRef.current = window.requestAnimationFrame(scanLoop);
    } catch (e: unknown) {
      stopCamera();
      logger.error("Air-gap camera start failed", { toolId: "air-gap-transfer", action: "startCamera", error: e });
      setError(
        e instanceof Error
          ? `Could not access camera: ${e.message}. Grant camera permission or paste KVA1 text frames below.`
          : "Could not access camera."
      );
    }
  }, [ingestFrameText, stopCamera]);

  const handlePasteIngest = useCallback(() => {
    setError("");
    const res = reassemblerRef.current.addTextBlock(pasteText);
    setStats((prev) => ({
      accepted: prev.accepted + res.accepted,
      duplicates: prev.duplicates + res.duplicates,
      rejected: prev.rejected + res.rejected,
    }));
    setLastMsg(`Parsed text block: ${res.accepted} accepted, ${res.duplicates} duplicate, ${res.rejected} rejected.`);
    setPasteText("");
    void tryFinalizeIfComplete();
  }, [pasteText, tryFinalizeIfComplete]);

  const handleReset = useCallback(() => {
    stopCamera();
    reassemblerRef.current = new AirGapReassembler();
    finalizingRef.current = false;
    setStatus(EMPTY_STATUS);
    setStats({ accepted: 0, duplicates: 0, rejected: 0 });
    setLastMsg("");
    setError("");
    if (finalUrl) revokeUrl(finalUrl);
    setFinalUrl("");
    setFinalResult(null);
    setZipInspect(null);
    setExtractedFiles((prev) => {
      prev.forEach((f) => revokeUrl(f.url));
      return [];
    });
  }, [finalUrl, revokeUrl, stopCamera]);

  const dataProgressText = status.totalFrames > 0
    ? `${status.receivedDataFrames} / ${status.totalFrames} data frames${status.hasManifest ? " + manifest" : " (waiting for manifest 0)"}`
    : "Waiting for first QR frame...";

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Camera Controls */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text">Scan QR Broadcast</h2>
            <p className="text-xs text-text-3 mt-0.5">
              Decoded locally with <code>jsQR</code>. Duplicate and out-of-order frames are handled automatically.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                disabled={Boolean(finalResult)}
                className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Start Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[44px] px-4 rounded-xl bg-error/10 text-error border border-error/20 text-xs font-bold inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <CameraOff className="w-4 h-4" aria-hidden="true" />
                <span>Stop Camera</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-3 rounded-xl border border-border bg-bg text-text-2 text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className={cameraActive ? "relative rounded-xl overflow-hidden bg-black border border-border max-w-md mx-auto" : "hidden"}>
          <video ref={videoRef} muted playsInline className="w-full h-auto block" aria-label="Live camera preview for QR scanning" />
        </div>
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {/* Progress Bar & Stats */}
        <div className="space-y-2 pt-2 border-t border-border">
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span className="font-semibold text-text">
              {status.sessionId ? `Session ${status.sessionId}: ` : ""}
              {dataProgressText}
            </span>
            <span className="font-mono tabular-nums text-primary font-bold">{status.progressPercent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-bg border border-border overflow-hidden">
            <div
              className="h-full w-full bg-primary origin-left transition-transform duration-200"
              style={{ transform: `scaleX(${status.progressPercent / 100})` }}
            />
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] font-mono text-text-3">
            <span>Accepted: {stats.accepted}</span>
            <span>Duplicates: {stats.duplicates}</span>
            <span>Rejected/CRC: {stats.rejected}</span>
          </div>
          {status.missingSeqs.length > 0 && (
            <p className="text-[11px] font-mono text-text-3 break-words">
              Missing frames: {status.missingSeqs.slice(0, 30).join(", ")}
              {status.missingSeqs.length > 30 ? ` … (+${status.missingSeqs.length - 30} more)` : ""}
            </p>
          )}
          {lastMsg && (
            <p role="status" aria-live="polite" className="text-xs text-text-2">
              {lastMsg}
            </p>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
          {error}
        </div>
      )}

      {/* Completed Verified File */}
      {finalResult && finalUrl && (
        <div className="bg-surface border border-success/40 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-sm font-bold text-text">Transfer Complete &amp; SHA-256 Verified</h3>
              <p className="text-xs text-text-3 font-mono break-all">
                {finalResult.fileName} ({(finalResult.size / 1024).toFixed(1)} KiB) · {finalResult.sha256}
              </p>
            </div>
          </div>

          <a
            href={finalUrl}
            download={finalResult.fileName}
            className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold inline-flex items-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download {finalResult.fileName}</span>
          </a>

          {zipInspect && (zipInspect.hasUnsafeEntries || zipInspect.hasEncryptedEntries) && (
            <div className="p-3 rounded-xl bg-warning/10 border border-warning/20 text-xs text-text flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Bundle archive contains encrypted or unsafe entries — auto-extraction skipped. Download the raw ZIP and inspect carefully in ZIP Extractor.
              </span>
            </div>
          )}

          {extractedFiles.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-border">
              <div className="text-xs font-bold text-text flex items-center gap-1.5">
                <FileArchive className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Extracted Bundle Files ({extractedFiles.length})</span>
              </div>
              <ul className="space-y-1.5">
                {extractedFiles.map((f) => (
                  <li key={f.path} className="flex items-center justify-between gap-2 bg-bg border border-border rounded-xl px-3 py-2 text-xs">
                    <span className="font-mono truncate text-text-2">
                      {f.path} ({(f.size / 1024).toFixed(1)} KiB)
                    </span>
                    <a
                      href={f.url}
                      download={f.path.split("/").pop() || "file"}
                      className="min-h-[36px] px-2.5 rounded-lg bg-surface border border-border text-primary font-semibold inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Text Frame Fallback */}
      {!finalResult && (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-text">
            <ClipboardPaste className="w-4 h-4 text-primary" aria-hidden="true" />
            <h3>Manual KVA1 Frame Fallback (No Camera)</h3>
          </div>
          <label htmlFor="airgap-paste-frames" className="sr-only">
            Paste KVA1 frames
          </label>
          <textarea
            id="airgap-paste-frames"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={3}
            spellCheck={false}
            placeholder="Paste one or more KVA1|... frame lines copied from Sender..."
            className="w-full p-3 rounded-xl bg-bg border border-border text-xs font-mono text-text resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />
          <button
            type="button"
            onClick={handlePasteIngest}
            disabled={!pasteText.trim()}
            className="min-h-[44px] px-4 rounded-xl border border-border bg-bg text-text text-xs font-bold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            Ingest Text Frames
          </button>
        </div>
      )}
    </div>
  );
}
