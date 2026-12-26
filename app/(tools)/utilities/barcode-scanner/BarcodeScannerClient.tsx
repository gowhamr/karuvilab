"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useWorkflowStore } from "@/src/store/workflowStore";
import {
  QrTransferMap,
  QrTransferSession,
  parseQrTransferFrame,
  addTransferFrame,
  reassembleTransfer,
  isLikelyBase64,
} from "@/src/lib/qr-transfer";
import { DropZone } from "@/components/ui/DropZone";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { useObjectUrlManager } from "@/src/lib/hooks";
import {
  Camera,
  Image as ImageIcon,
  VideoOff,
  ScanLine,
  ExternalLink,
  AlertCircle,
  FileDown,
  RotateCcw,
} from "lucide-react";
import { m } from "framer-motion";
import { useToast } from "@/components/ui/Toast";

// ─── Feature detection ──────────────────────────────────────────────────────

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string; format?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (): BarcodeDetectorInstance;
}

interface WindowWithBarcode {
  BarcodeDetector?: BarcodeDetectorConstructor;
  scheduler?: { yield?: () => Promise<void> };
  webkitAudioContext?: typeof AudioContext;
}

let detectorInstance: BarcodeDetectorInstance | null = null;
function getBarcodeDetector(): BarcodeDetectorInstance | null {
  if (typeof window === "undefined") return null;
  const Ctor = (window as unknown as WindowWithBarcode).BarcodeDetector;
  if (!Ctor) return null;
  if (!detectorInstance) {
    detectorInstance = new Ctor();
  }
  return detectorInstance;
}

async function yieldToMain(): Promise<void> {
  const win = typeof window !== "undefined" ? (window as unknown as WindowWithBarcode) : undefined;
  if (win?.scheduler && typeof win.scheduler.yield === "function") {
    await win.scheduler.yield();
  } else {
    await new Promise<void>((r) => setTimeout(r, 0));
  }
}

function isBarcodeDetectorSupported(): boolean {
  return typeof window !== "undefined" && "BarcodeDetector" in window;
}

// ─── jsQR fallback (loaded dynamically when BarcodeDetector is absent) ──────

type JsQRFn = (data: Uint8ClampedArray, width: number, height: number) => { data: string } | null;
let jsqrModule: JsQRFn | null = null;
let jsqrLoadAttempted = false;

async function loadJsQR(): Promise<JsQRFn | null> {
  if (jsqrLoadAttempted) return jsqrModule;
  jsqrLoadAttempted = true;
  try {
    const mod = await import("jsqr");
    jsqrModule = (mod.default ?? mod) as unknown as JsQRFn;
    return jsqrModule;
  } catch {
    return null;
  }
}

// ─── Canvas frame extraction ─────────────────────────────────────────────────

function getVideoFrameImageData(video: HTMLVideoElement, canvas: HTMLCanvasElement): ImageData | null {
  if (video.readyState < 2 || video.videoWidth === 0) return null;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function BarcodeScannerClient() {
  const router = useRouter();
  const { toast } = useToast();
  const { createUrl, revokeUrl } = useObjectUrlManager();

  const [mode, setMode] = useState<"camera" | "image">("camera");
  const [transferEntryMode, setTransferEntryMode] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [format, setFormat] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);
  const [fallbackUnavailable, setFallbackUnavailable] = useState(false);

  // Multi-QR transfer state (ref mirrors state so rAF loop reads latest without restarting camera)
  const transferMapRef = useRef<QrTransferMap>({});
  const [activeTransfer, setActiveTransfer] = useState<QrTransferSession | null>(null);
  const lastDupNoticeRef = useRef<number>(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scanTrigger, setScanTrigger] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "transfer") {
      setTransferEntryMode(true);
    }
  }, []);

  const openInBase64Decode = useCallback(
    (payload: string) => {
      useWorkflowStore.getState().setPendingBase64Decode({ data: payload, fromQr: true });
      router.push("/developer-tools/base64/");
    },
    [router]
  );

  const handleDecodedValue = useCallback(
    (rawValue: string, detectedFormat: string, stopCameraFn?: () => void): boolean => {
      const frame = parseQrTransferFrame(rawValue);
      if (!frame) {
        // Normal single QR / barcode behavior unchanged
        setResult(rawValue);
        setFormat(detectedFormat);
        beep();
        toast("Scan successful", "success");
        stopCameraFn?.();
        return true; // stop scanning loop
      }

      const addRes = addTransferFrame(transferMapRef.current, frame);
      transferMapRef.current = addRes.nextMap;
      setActiveTransfer(addRes.session);
      setFormat(detectedFormat);
      setResult(null);

      if (addRes.status === "conflict") {
        setError(`Frame total mismatch for transfer ${frame.transferId}. Reset transfer to restart.`);
        return false;
      }

      if (addRes.status === "duplicate") {
        const now = Date.now();
        if (now - lastDupNoticeRef.current > 2000) {
          lastDupNoticeRef.current = now;
          toast(`Frame ${frame.index} already scanned — waiting for missing frames`, "info");
        }
        return false; // keep scanning
      }

      beep();
      if (addRes.session.isComplete) {
        const assembled = reassembleTransfer(addRes.session);
        if (assembled !== null) {
          stopCameraFn?.();
          toast(`All ${addRes.session.total} frames received — opening decoder`, "success");
          openInBase64Decode(assembled);
          return true;
        }
      }

      toast(`Received frame ${frame.index} (${addRes.session.receivedCount}/${addRes.session.total})`, "info");
      return false; // keep scanning continuously
    },
    [openInBase64Decode, toast]
  );

  useEffect(() => {
    if (mode !== "camera") return;

    let active = true;
    let localStream: MediaStream | null = null;
    let animFrame: number | null = null;

    const nativeSupported = isBarcodeDetectorSupported();

    const stopCamera = () => {
      active = false;
      localStream?.getTracks().forEach((t) => t.stop());
      setStream(null);
      if (animFrame) cancelAnimationFrame(animFrame);
    };

    const scanFrame = async () => {
      if (!videoRef.current || !canvasRef.current || !active) return;

      if (nativeSupported) {
        try {
          const detector = getBarcodeDetector();
          const barcodes = detector ? await detector.detect(videoRef.current) : [];
          if (barcodes.length > 0 && active && barcodes[0]) {
            const shouldStop = handleDecodedValue(
              barcodes[0].rawValue,
              barcodes[0].format ?? "barcode",
              stopCamera
            );
            if (shouldStop) return;
          }
        } catch {
          // ignore per-frame errors; keep scanning
        }
      } else {
        const jsqr = await loadJsQR();
        if (!jsqr) {
          if (active) {
            setFallbackUnavailable(true);
            setError(
              "Native barcode scanning is not supported in this browser, and the fallback library (jsqr) is not installed. " +
                "Please use Chrome/Edge, or switch to Image mode and upload a QR code image."
            );
          }
          return;
        }
        setUsingFallback(true);
        const imageData = getVideoFrameImageData(videoRef.current, canvasRef.current);
        if (imageData) {
          await yieldToMain();
          const code = jsqr(imageData.data, imageData.width, imageData.height);
          if (code && active) {
            const shouldStop = handleDecodedValue(code.data, "qr_code (jsqr fallback)", stopCamera);
            if (shouldStop) return;
          }
        }
      }

      if (active) {
        animFrame = requestAnimationFrame(scanFrame);
      }
    };

    const startCamera = async () => {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        localStream = mediaStream;
        setStream(mediaStream);
        if (videoRef.current) videoRef.current.srcObject = mediaStream;
        void scanFrame();
      } catch {
        setError("Could not access camera. Please allow camera permissions or try image upload.");
        toast("Could not access camera", "error");
        setMode("image");
      }
    };

    if (!nativeSupported) setUsingFallback(true);

    void startCamera();

    return () => {
      stopCamera();
    };
  }, [mode, scanTrigger, toast, handleDecodedValue]);

  useEffect(() => {
    return () => {
      if (globalAudioCtx && globalAudioCtx.state !== "closed") {
        globalAudioCtx.close().catch(() => {});
        globalAudioCtx = null;
      }
    };
  }, []);

  const handleResetTransfer = () => {
    transferMapRef.current = {};
    setActiveTransfer(null);
    setError(null);
    setResult(null);
    setScanTrigger((prev) => prev + 1);
  };

  const handleImageUpload = useCallback(
    async (files: FileList | File[]) => {
      const file = files[0];
      if (!file) return;

      setError(null);
      const img = new Image();
      const url = createUrl(file);
      try {
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not decode the uploaded image file."));
          img.src = url;
        });

        if (isBarcodeDetectorSupported()) {
          try {
            const detector = getBarcodeDetector();
            const barcodes = detector ? await detector.detect(img) : [];
            if (barcodes.length > 0 && barcodes[0]) {
              handleDecodedValue(barcodes[0].rawValue, barcodes[0].format ?? "barcode");
            } else {
              setError("No barcode found in this image.");
              toast("No barcode found.", "error");
            }
          } catch {
            setError("Error analyzing image.");
            toast("Failed to analyze image.", "error");
          }
        } else {
          setUsingFallback(true);
          const jsqr = await loadJsQR();
          if (!jsqr) {
            setFallbackUnavailable(true);
            setError(
              "QR scanning is not supported in this browser and the fallback library (jsqr) is not available. " +
                "Try Chrome or Edge for full barcode support."
            );
            return;
          }

          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            await yieldToMain();
            const code = jsqr(imageData.data, imageData.width, imageData.height);
            if (code) {
              handleDecodedValue(code.data, "qr_code (jsqr fallback)");
            } else {
              setError("No QR code found in this image. Note: fallback mode only detects QR codes, not other barcode formats.");
              toast("No QR code found.", "error");
            }
          }
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Could not load the uploaded image.";
        setError(msg);
        toast(msg, "error");
      } finally {
        revokeUrl(url);
      }
    },
    [createUrl, revokeUrl, toast, handleDecodedValue]
  );

  const missingPreview = activeTransfer
    ? activeTransfer.missingIndices.slice(0, 20).join(", ") +
      (activeTransfer.missingIndices.length > 20 ? ", …" : "")
    : "";

  return (
    <div className="space-y-6">
      {transferEntryMode && !activeTransfer && (
        <div role="status" className="p-4 bg-primary/10 border border-primary/25 rounded-card text-sm text-text">
          <strong>Scan to File ready:</strong> Point your camera at the sender&apos;s QR code (single or multi-frame transfer). When all frames are received, you will be redirected to the Base64 file decoder automatically.
        </div>
      )}

      {/* Browser compatibility notice */}
      {usingFallback && !fallbackUnavailable && (
        <div className="p-4 bg-warning/10 border border-warning/30 rounded-card flex items-start gap-3" role="alert">
          <AlertCircle className="w-5 h-5 text-warning-text shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-semibold text-text">Fallback mode — QR codes only</p>
            <p className="text-text-2 mt-0.5">
              Your browser doesn&apos;t support the native Barcode Detection API (Firefox/Safari/iOS). A JS fallback is active and can detect <strong>QR codes</strong> only. For full barcode format support (EAN, Code128, etc.), use Chrome or Edge on desktop.
            </p>
          </div>
        </div>
      )}

      <ToolWorkspace
        tabs={{
          options: [
            { id: "camera", label: "Camera", icon: <Camera className="w-4 h-4" aria-hidden="true" /> },
            { id: "image", label: "Image", icon: <ImageIcon className="w-4 h-4" aria-hidden="true" /> },
          ],
          activeId: mode,
          onChange: (id) => setMode(id as "camera" | "image"),
        }}
        input={
          <>
            {mode === "camera" ? (
              <div className="relative aspect-square md:aspect-video bg-black rounded-card overflow-hidden border border-border">
                {stream ? (
                  <>
                    <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                    <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none" />
                    <m.div
                      className="absolute inset-x-12 h-0.5 bg-primary shadow-glow-primary motion-reduce:hidden"
                      animate={{ top: ["20%", "80%", "20%"] }}
                      transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
                    />
                  </>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-text-muted space-y-4">
                    <VideoOff className="w-16 h-16 opacity-20" aria-hidden="true" />
                    <p className="text-sm font-medium">Camera is inactive</p>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>
            ) : (
              <DropZone
                onFilesSelected={(files) => void handleImageUpload(files)}
                accept="image/*"
                title={activeTransfer ? "Upload next QR transfer frame" : "Upload Image"}
                description={
                  activeTransfer
                    ? `Received ${activeTransfer.receivedCount}/${activeTransfer.total} — drop another frame image`
                    : "Upload an image containing a QR or barcode"
                }
                icon={<ScanLine className="w-8 h-8 text-accent-text" aria-hidden="true" />}
              />
            )}

            {error && (
              <div className="p-4 bg-danger/10 text-danger-text text-sm font-medium rounded-card border border-danger/25" role="alert">
                {error}
              </div>
            )}
          </>
        }
        output={
          <div className="space-y-5 flex flex-col h-full">
            {activeTransfer && (
              <div className="p-4 bg-surface border border-border rounded-card space-y-3" aria-live="polite">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-text">
                      Multi-QR transfer in progress
                    </h2>
                    <p className="text-xs font-mono text-text-muted truncate">
                      ID: {activeTransfer.transferId}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-accent-text tabular-nums shrink-0">
                    {activeTransfer.receivedCount}/{activeTransfer.total} received
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="QR transfer progress"
                  aria-valuemin={0}
                  aria-valuemax={activeTransfer.total}
                  aria-valuenow={activeTransfer.receivedCount}
                  className="w-full h-2.5 bg-bg border border-border rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-primary transition-[width] duration-200"
                    style={{ width: `${Math.round((activeTransfer.receivedCount / activeTransfer.total) * 100)}%` }}
                  />
                </div>

                {activeTransfer.missingIndices.length > 0 && (
                  <p className="text-xs text-text-2 leading-relaxed">
                    <strong className="text-text">Missing frames:</strong>{" "}
                    <span className="font-mono tabular-nums">{missingPreview}</span>
                    <span className="block text-text-muted mt-0.5">
                      Point your camera at a missing frame number on the sender&apos;s screen. Duplicate frames are ignored automatically.
                    </span>
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleResetTransfer}
                  className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 bg-bg border border-border rounded-btn text-xs font-medium text-text hov:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset transfer</span>
                </button>
              </div>
            )}

            <ToolResultArea value={result || ""} label="Scanned Data" />

            {result && (
              <div className="flex flex-col gap-3">
                {result.startsWith("http") && (
                  <a
                    href={result}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center justify-center gap-2 w-full py-3 bg-primary/10 text-accent-text rounded-btn font-medium text-sm hov:bg-primary/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    <span>Open link</span>
                  </a>
                )}
                {(transferEntryMode || isLikelyBase64(result)) && (
                  <button
                    type="button"
                    onClick={() => openInBase64Decode(result)}
                    className="flex min-h-11 items-center justify-center gap-2 w-full py-3 bg-success-bg text-white rounded-btn font-medium text-sm hov:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" aria-hidden="true" />
                    <span>Decode to file</span>
                  </button>
                )}
                <button
                  id="barcode-recreate-qr"
                  type="button"
                  onClick={() => {
                    useWorkflowStore.getState().setPendingQrData(result);
                    router.push("/utilities/qrcode/");
                  }}
                  className="flex min-h-11 items-center justify-center gap-2 w-full py-3 bg-primary hov:bg-primary-hover text-white rounded-btn font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  Recreate QR
                </button>
              </div>
            )}

            {format && (
              <div className="p-3.5 bg-surface border border-border rounded-card flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Format</span>
                <span className="text-xs font-semibold text-accent-text bg-primary/10 px-2.5 py-1 rounded-md">
                  {format.toUpperCase()}
                </span>
              </div>
            )}

            {result && mode === "camera" && (
              <button
                id="barcode-scan-another"
                type="button"
                onClick={() => {
                  setResult(null);
                  setFormat(null);
                  setScanTrigger((prev) => prev + 1);
                }}
                className="w-full min-h-11 py-3 bg-surface border border-border text-text rounded-btn font-medium text-sm hov:border-primary hov:text-accent-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Scan another
              </button>
            )}
          </div>
        }
      />
    </div>
  );
}

let globalAudioCtx: AudioContext | null = null;
function beep() {
  try {
    if (!globalAudioCtx || globalAudioCtx.state === "closed") {
      const AudioCtxCtor = window.AudioContext || (window as unknown as WindowWithBarcode).webkitAudioContext;
      if (!AudioCtxCtor) return;
      globalAudioCtx = new AudioCtxCtor();
    }
    const ctx = globalAudioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.05);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch {}
}
