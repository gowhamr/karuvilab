"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useObjectUrlManager, useAsyncSafeState } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { formatError } from "@/src/lib/formatError";
import { logger } from "@/src/lib/logger";
import { loadAny, encodeBmp } from "@/src/format-utils";
import { formatBytes, downloadBlob, replaceExt } from "@/src/utils";
import { cn } from "@/src/lib/utils";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import {
  Download,
  RefreshCw,
  ImageIcon,
  Sparkles,
  AlertCircle,
  Info,
  FileImage,
  HardDrive,
  Check,
  Palette,
  AlertTriangle,
} from "lucide-react";

const BG_COLOR_OPTIONS = [
  { label: "White Fill", value: "#FFFFFF", desc: "Recommended for transparent images" },
  { label: "Black Fill", value: "#000000", desc: "Black background" },
  { label: "None (Canvas Alpha)", value: "transparent", desc: "Direct alpha to 24-bit RGB" },
];

export default function BmpConverterClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();

  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [loadedElement, setLoadedElement] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const [bgColor, setBgColor] = useState<string>("#FFFFFF");
  const [isProcessing, setIsProcessing] = useAsyncSafeState<boolean>(false);
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [convertedUrl, setConvertedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const convertedUrlRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);

  // Update converted blob and create URL safely
  const updateConvertedUrl = useCallback(
    (blob: Blob) => {
      if (convertedUrlRef.current) {
        revokeUrl(convertedUrlRef.current);
      }
      const url = createUrl(blob);
      convertedUrlRef.current = url;
      setConvertedUrl(url);
      setConvertedBlob(blob);
    },
    [createUrl, revokeUrl]
  );

  // Perform actual BMP encoding
  const performConversion = useCallback(
    async (
      element: HTMLImageElement | HTMLCanvasElement,
      background: string
    ) => {
      const reqId = ++requestIdRef.current;
      setIsProcessing(true);
      setError(null);

      // Brief timeout to ensure UI updates processing spinner before CPU work
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (reqId !== requestIdRef.current) return;

      try {
        const width = "naturalWidth" in element ? element.naturalWidth : element.width;
        const height = "naturalHeight" in element ? element.naturalHeight : element.height;

        if (!width || !height) {
          throw new Error("Unable to determine image dimensions.");
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Could not initialize 2D rendering context.");
        }

        // Fill background color if requested (prevents transparent PNGs/WebPs turning black)
        if (background !== "transparent") {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, width, height);
        }

        ctx.drawImage(element, 0, 0);

        const bmpBlob = encodeBmp(canvas);
        if (reqId !== requestIdRef.current) return;
        if (!bmpBlob || bmpBlob.size === 0) {
          throw new Error("BMP encoding produced an empty file.");
        }

        updateConvertedUrl(bmpBlob);
      } catch (err: unknown) {
        if (reqId !== requestIdRef.current) return;
        logger.error("BMP conversion error", { toolId: "bmp-converter", error: err });
        setError(formatError(err));
      } finally {
        if (reqId === requestIdRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [setIsProcessing, updateConvertedUrl]
  );

  // Handle file drop/upload
  const handleFileSelect = async (files: File[]) => {
    if (!files || files.length === 0) return;
    const selectedFile = files[0];
    if (!selectedFile) return;

    // Reset current outputs
    if (originalUrl) revokeUrl(originalUrl);
    if (convertedUrlRef.current) {
      revokeUrl(convertedUrlRef.current);
      convertedUrlRef.current = null;
    }
    setConvertedUrl(null);
    setConvertedBlob(null);
    setError(null);

    setFile(selectedFile);
    const origUrl = createUrl(selectedFile);
    setOriginalUrl(origUrl);

    setIsProcessing(true);
    try {
      const element = await loadAny(selectedFile);
      setLoadedElement(element);

      const w = "naturalWidth" in element ? element.naturalWidth : element.width;
      const h = "naturalHeight" in element ? element.naturalHeight : element.height;
      setDimensions({ width: w, height: h });

      await performConversion(element, bgColor);
    } catch (err: unknown) {
      logger.error("Image loading error", { toolId: "bmp-converter", error: err });
      setError(formatError(err));
      setIsProcessing(false);
    }
  };

  // Re-run conversion when background color changes
  useEffect(() => {
    if (loadedElement) {
      performConversion(loadedElement, bgColor);
    }
  }, [bgColor, loadedElement, performConversion]);

  // Reset tool
  const handleReset = () => {
    if (originalUrl) revokeUrl(originalUrl);
    if (convertedUrlRef.current) {
      revokeUrl(convertedUrlRef.current);
      convertedUrlRef.current = null;
    }
    setFile(null);
    setOriginalUrl(null);
    setLoadedElement(null);
    setDimensions(null);
    setConvertedBlob(null);
    setConvertedUrl(null);
    setError(null);
  };

  // Trigger download with .bmp extension
  const handleDownload = () => {
    if (!convertedUrl || !file) return;
    const targetFilename = replaceExt(file.name, "bmp");
    downloadBlob(convertedUrl, targetFilename);
  };

  // File size metrics & expansion calculations
  const originalSize = file?.size || 0;
  const bmpSize = convertedBlob?.size || 0;
  const isBmpLarger = bmpSize > originalSize;
  const sizeRatio = originalSize > 0 && bmpSize > 0 ? (bmpSize / originalSize).toFixed(1) : "1.0";
  const isHuge = bmpSize > 10 * 1024 * 1024; // > 10MB

  return (
    <div className="w-full space-y-8 pb-16">
      {/* Header Info & Privacy */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-1 flex items-center gap-3">
            <Sparkles className="w-7 h-7 text-blue" aria-hidden="true" />
            BMP Converter
          </h1>
          <p className="text-sm text-text-3 mt-1">
            Convert PNG, JPEG, WebP, HEIC &amp; TIFF images into uncompressed Windows Bitmap (BMP) format.
          </p>
        </div>
        <PrivacyBadge />
      </div>

      {/* File Upload DropZone */}
      {!file ? (
        <ToolWorkspace
          layout="stacked"
          input={
            <DropZone
              onFilesSelected={handleFileSelect}
              accept="image/*,.heic,.heif,.tiff,.tif,.bmp"
              title="Drop image here to convert to BMP"
              description="Supports PNG, JPEG, WebP, HEIC, TIFF, GIF, and more"
            />
          }
        />
      ) : (
        <ToolWorkspace
          layout="split"
          input={
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-blue/10 rounded-xl text-blue">
                    <FileImage className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-text-1 truncate max-w-xs sm:max-w-md">
                      {file.name}
                    </h3>
                    {dimensions && (
                      <p className="text-xs text-text-3 tabular-nums">
                        {dimensions.width} × {dimensions.height} px • {formatBytes(originalSize)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex items-center gap-2 min-h-11 px-4 py-2 text-sm font-medium text-text-2 bg-elevated hover:bg-hover rounded-xl border border-border transition-colors focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  Change Image
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-text-1 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-text-3" aria-hidden="true" />
                  Original Image
                </span>
                <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-elevated text-text-3 border border-border uppercase">
                  {file.name.split(".").pop() || "ORIGINAL"}
                </span>
              </div>

              {/* Preview Box */}
              <div className="relative w-full flex-1 min-h-[260px] max-h-[380px] rounded-xl overflow-hidden border border-border bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] flex items-center justify-center p-4">
                {originalUrl && (
                  <img
                    src={originalUrl}
                    alt="Original Preview"
                    className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
                  />
                )}
              </div>

              {/* Specs */}
              <div className="flex items-center justify-between text-xs text-text-2 pt-2 border-t border-border tabular-nums">
                <span>
                  Original Size: <strong className="text-text-1">{formatBytes(originalSize)}</strong>
                </span>
                {dimensions && (
                  <span>
                    Dimensions: <strong className="text-text-1">{dimensions.width} × {dimensions.height}</strong>
                  </span>
                )}
              </div>
            </div>
          }
          optionsPanel={
            <div className="space-y-3">
              <span className="text-sm font-medium text-text-1 flex items-center gap-2">
                <Palette className="w-4 h-4 text-blue" aria-hidden="true" />
                Background Fill (For Transparent Images)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {BG_COLOR_OPTIONS.map((opt) => (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => setBgColor(opt.value)}
                    className={cn(
                      "flex items-center justify-between min-h-11 p-3 rounded-xl border text-left text-xs transition-all focus-visible:ring-2 focus-visible:ring-border-focus outline-none",
                      bgColor === opt.value
                        ? "bg-blue/10 border-blue text-text-1 font-medium"
                        : "bg-elevated border-border text-text-2 hover:border-border-2"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-4 h-4 rounded-full border border-border shrink-0"
                        style={{
                          backgroundColor:
                            opt.value === "transparent" ? "#94a3b8" : opt.value,
                        }}
                      />
                      <div>
                        <p className="font-medium text-text-1">{opt.label}</p>
                        <p className="text-xs text-text-3">{opt.desc}</p>
                      </div>
                    </div>
                    {bgColor === opt.value && <Check className="w-4 h-4 text-blue shrink-0" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          }
          output={
            <div className="flex flex-col space-y-4 h-full">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-text-1 flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-blue" aria-hidden="true" />
                  BMP Bitmap Output
                </span>
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue/10 text-blue border border-blue/20">
                  24-BIT UNCOMPRESSED BMP
                </span>
              </div>

              {/* Preview Box */}
              <div className="relative flex-1 min-h-[260px] max-h-[380px] rounded-xl overflow-hidden border border-border bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] flex items-center justify-center p-4">
                {isProcessing && (
                  <div className="absolute inset-0 bg-surface/80 backdrop-blur-sm z-content flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="w-7 h-7 text-blue animate-spin" aria-hidden="true" />
                    <span className="text-xs font-medium text-text-2">Encoding BMP pixels...</span>
                  </div>
                )}
                {convertedUrl ? (
                  <img
                    src={convertedUrl}
                    alt="BMP Converted Output Preview"
                    className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
                  />
                ) : (
                  <div className="text-center text-text-muted">
                    <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-50" aria-hidden="true" />
                    <p className="text-xs">BMP Preview will appear here</p>
                  </div>
                )}
              </div>

              {/* Converted Stats & Action Button */}
              <div className="space-y-3 pt-2 border-t border-border">
                <div aria-live="polite" className="flex items-center justify-between text-xs text-text-2 tabular-nums">
                  <span>
                    BMP File Size:{" "}
                    <strong className="text-text-1">
                      {convertedBlob ? formatBytes(bmpSize) : "—"}
                    </strong>
                  </span>
                  <span>
                    Target Extension: <strong className="text-blue">.bmp</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!convertedUrl || isProcessing}
                  className="w-full min-h-11 py-3 px-4 bg-blue hover:bg-blue-dark disabled:opacity-50 text-white font-medium text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all duration-150 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download BMP Image
                </button>
              </div>
            </div>
          }
          infoPanel={
            <div className="space-y-4">
              {error && (
                <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-xl flex items-start gap-3 text-error">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-sm">
                    <p className="font-semibold">Conversion Error</p>
                    <p className="mt-0.5">{error}</p>
                  </div>
                </div>
              )}

              {convertedBlob && (isBmpLarger || isHuge) && (
                <div
                  aria-live="polite"
                  className={cn(
                    "p-4 rounded-xl border flex items-start gap-3 text-sm tabular-nums",
                    isHuge
                      ? "bg-warning/10 border-warning/30 text-warning"
                      : "bg-blue/10 border-blue/20 text-blue"
                  )}
                >
                  {isHuge ? (
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
                  ) : (
                    <Info className="w-5 h-5 shrink-0 mt-0.5 text-blue" aria-hidden="true" />
                  )}
                  <div className="space-y-1">
                    <p className="font-semibold flex items-center gap-2">
                      <span>Uncompressed Bitmap Output</span>
                      <span className="px-2 py-0.5 text-xs font-bold rounded bg-warning/20 text-warning">
                        {sizeRatio}× size of original
                      </span>
                    </p>
                    <p className="text-xs leading-relaxed opacity-90">
                      BMP stores 24-bit raw RGB pixel data without compression. At{" "}
                      <strong>
                        {dimensions?.width} × {dimensions?.height}
                      </strong>{" "}
                      pixels, this BMP file uses <strong>{formatBytes(bmpSize)}</strong>. This large size is standard for uncompressed BMP image files.
                    </p>
                  </div>
                </div>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
