"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useObjectUrlManager, useAsyncSafeState } from "@/src/lib/hooks";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { formatError } from "@/src/lib/formatError";
import { loadAny } from "@/src/format-utils";
import { formatBytes } from "@/src/utils";
import { cn } from "@/src/lib/utils";
import { m, AnimatePresence } from "framer-motion";
import {
  Download,
  RefreshCw,
  Sliders,
  ImageIcon,
  Sparkles,
  AlertCircle,
  Check,
  Zap,
  TrendingDown,
  Info,
  FileImage,
  ArrowRight,
} from "lucide-react";

const QUALITY_PRESETS = [
  { label: "Max Compress", value: 60, desc: "Smallest size" },
  { label: "Balanced", value: 80, desc: "Recommended" },
  { label: "High Quality", value: 95, desc: "Near lossless" },
];

export default function WebPConverterClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();

  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [loadedElement, setLoadedElement] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const [quality, setQuality] = useState<number>(80);
  const [qualityInput, setQualityInput] = useState<string>("80");
  const [isProcessing, setIsProcessing] = useAsyncSafeState(false);
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [convertedUrl, setConvertedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const convertedUrlRef = useRef<string | null>(null);

  // Clean up previous URLs
  const updateConvertedUrl = useCallback((blob: Blob) => {
    if (convertedUrlRef.current) {
      revokeUrl(convertedUrlRef.current);
    }
    const url = createUrl(blob);
    convertedUrlRef.current = url;
    setConvertedUrl(url);
    setConvertedBlob(blob);
  }, [createUrl, revokeUrl]);

  // Convert canvas/image to WebP
  const performConversion = useCallback(async (
    element: HTMLImageElement | HTMLCanvasElement,
    q: number
  ) => {
    setIsProcessing(true);
    setError(null);
    try {
      const width = element instanceof HTMLImageElement ? (element.naturalWidth || element.width) : element.width;
      const height = element instanceof HTMLImageElement ? (element.naturalHeight || element.height) : element.height;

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

      ctx.drawImage(element, 0, 0);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error("Failed to encode canvas to WebP format."));
          },
          "image/webp",
          q / 100
        );
      });

      updateConvertedUrl(blob);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setIsProcessing(false);
    }
  }, [setIsProcessing, updateConvertedUrl]);

  // Handle initial file selection
  const handleFileSelect = async (files: File[]) => {
    if (!files || files.length === 0) return;
    const selectedFile = files[0];
    if (!selectedFile) return;
    
    // Reset state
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
      const w = element instanceof HTMLImageElement ? (element.naturalWidth || element.width) : element.width;
      const h = element instanceof HTMLImageElement ? (element.naturalHeight || element.height) : element.height;
      setDimensions({ width: w, height: h });
      setLoadedElement(element);
    } catch (err) {
      setError(formatError(err));
      setIsProcessing(false);
    }
  };

  // Re-convert cleanly when image loads or quality changes
  useEffect(() => {
    if (loadedElement) {
      const timeoutId = setTimeout(() => {
        performConversion(loadedElement, quality);
      }, 100);
      return () => clearTimeout(timeoutId);
    }
  }, [quality, loadedElement, performConversion]);

  const handleQualitySelect = useCallback((val: number) => {
    const clamped = Math.min(100, Math.max(1, Math.round(val)));
    setQuality(clamped);
    setQualityInput(String(clamped));
  }, []);

  // Reset tool state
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

  // Download output image
  const handleDownload = () => {
    if (!convertedUrl || !file) return;
    const cleanName = file.name.replace(/\.[^.]+$/, "");
    const a = document.createElement("a");
    a.href = convertedUrl;
    a.download = `${cleanName}.webp`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Size savings calculation
  const originalSize = file?.size || 0;
  const webpSize = convertedBlob?.size || 0;
  const sizeDiff = webpSize - originalSize;
  const percentSaved = originalSize > 0 ? Math.round(((originalSize - webpSize) / originalSize) * 100) : 0;
  const isSmaller = sizeDiff < 0;

  return (
    <div className="w-full space-y-8 pb-16">
      {/* Header Info & Privacy */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-text flex items-center gap-3">
            <Sparkles className="w-6 h-6 text-primary" aria-hidden="true" />
            WebP Converter
          </h2>
          <p className="text-sm text-text-3 mt-1">
            Convert PNG, JPEG, HEIC, TIFF &amp; BMP images to lightweight, web-optimized WebP.
          </p>
        </div>
        <PrivacyBadge />
      </div>

      <ToolWorkspace
        layout="stacked"
        input={
          !file ? (
            <DropZone
              onFilesDrop={handleFileSelect}
              accept="image/*,.heic,.heif,.tiff,.tif,.bmp"
              title="Drop image here to convert to WebP"
              subtitle="Supports PNG, JPEG, HEIC, TIFF, BMP, WebP, GIF"
            />
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-primary/10 rounded-xl text-primary">
                    <FileImage className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-text truncate max-w-xs sm:max-w-md">
                      {file.name}
                    </h3>
                    {dimensions && (
                      <p className="text-xs text-text-3 tabular-nums">
                        {dimensions.width} × {dimensions.height} px • {formatBytes(file.size)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex items-center gap-2 px-4 py-2 min-h-11 text-sm font-medium text-text-2 bg-elevated hover:bg-hover rounded-xl border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  Change Image
                </button>
              </div>

              {/* Quality Slider & Presets */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label htmlFor="webp-quality-slider" className="text-sm font-medium text-text flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-primary" aria-hidden="true" />
                    WebP Quality: <span className="text-primary font-bold tabular-nums">{quality}%</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quality presets">
                    {QUALITY_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        aria-pressed={quality === preset.value}
                        onClick={() => handleQualitySelect(preset.value)}
                        className={cn(
                          "px-3 py-1.5 min-h-11 text-xs font-medium rounded-lg border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                          quality === preset.value
                            ? "bg-primary text-white border-primary shadow-sm"
                            : "bg-elevated text-text-2 border-border hover:border-primary/50"
                        )}
                      >
                        {preset.label} ({preset.value}%)
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <input
                    id="webp-quality-slider"
                    type="range"
                    min="1"
                    max="100"
                    value={quality}
                    onChange={(e) => handleQualitySelect(Number(e.target.value))}
                    className="w-full h-2 bg-hover rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                  <input
                    aria-label="WebP quality percentage"
                    type="number"
                    min="1"
                    max="100"
                    value={qualityInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setQualityInput(raw);
                      const num = Number(raw);
                      if (raw !== "" && Number.isFinite(num) && num >= 1 && num <= 100) {
                        setQuality(Math.round(num));
                      }
                    }}
                    onBlur={() => {
                      const num = Number(qualityInput);
                      handleQualitySelect(Number.isFinite(num) && qualityInput !== "" ? num : quality);
                    }}
                    className="w-16 min-h-11 px-2.5 py-1 text-center text-sm font-medium tabular-nums bg-elevated border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-border-focus"
                  />
                </div>
              </div>

              {/* Error Alert */}
              {error && (
                <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-xl flex items-start gap-3 text-error">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-sm">
                    <p className="font-semibold">Conversion Error</p>
                    <p className="mt-0.5">{error}</p>
                  </div>
                </div>
              )}
            </div>
          )
        }
        output={
          file ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
              {/* Left Card: Original */}
              <div className="flex flex-col space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-text flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-text-3" aria-hidden="true" />
                    Original Image
                  </span>
                  <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-elevated text-text-3 border border-border">
                    {file.type || file.name.split('.').pop()?.toUpperCase() || "Original"}
                  </span>
                </div>

                {/* Preview Box */}
                <div className="relative flex-1 min-h-[260px] max-h-[400px] rounded-xl overflow-hidden border border-border bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] flex items-center justify-center p-4">
                  {originalUrl && (
                    <img
                      src={originalUrl}
                      alt="Original Preview"
                      className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
                    />
                  )}
                </div>

                {/* File Info */}
                <div className="flex items-center justify-between text-xs text-text-2 pt-2 border-t border-border tabular-nums">
                  <span>Size: <strong className="text-text">{formatBytes(originalSize)}</strong></span>
                  {dimensions && <span>Dimensions: <strong className="text-text">{dimensions.width} × {dimensions.height}</strong></span>}
                </div>
              </div>

              {/* Right Card: WebP Output */}
              <div className="flex flex-col space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-text flex items-center gap-2">
                    <Zap className="w-4 h-4 text-success" aria-hidden="true" />
                    WebP Output
                  </span>
                  {convertedBlob && (
                    <span
                      className={cn(
                        "px-2.5 py-0.5 text-xs font-semibold rounded-full flex items-center gap-1 border tabular-nums",
                        isSmaller
                          ? "bg-success/10 text-success border-success/20"
                          : "bg-warning/10 text-warning border-warning/20"
                      )}
                    >
                      {isSmaller ? <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" /> : null}
                      {isSmaller ? `${percentSaved}% Smaller` : `+${Math.abs(percentSaved)}% Size`}
                    </span>
                  )}
                </div>

                {/* Preview Box */}
                <div className="relative flex-1 min-h-[260px] max-h-[400px] rounded-xl overflow-hidden border border-border bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] flex items-center justify-center p-4">
                  {isProcessing && (
                    <div role="status" aria-live="polite" className="absolute inset-0 bg-surface/80 backdrop-blur-sm z-content flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-7 h-7 text-primary animate-spin" aria-hidden="true" />
                      <span className="text-xs font-medium text-text-2">Converting to WebP...</span>
                    </div>
                  )}
                  {convertedUrl ? (
                    <img
                      src={convertedUrl}
                      alt="WebP Converted Preview"
                      className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
                    />
                  ) : (
                    <div className="text-center text-text-muted">
                      <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-50" aria-hidden="true" />
                      <p className="text-xs">WebP Preview will appear here</p>
                    </div>
                  )}
                </div>

                {/* Converted Stats & Download Button */}
                <div className="space-y-3 pt-2 border-t border-border mt-auto">
                  <div className="flex items-center justify-between text-xs text-text-2 tabular-nums">
                    <span>WebP Size: <strong className="text-text">{convertedBlob ? formatBytes(webpSize) : "—"}</strong></span>
                    <span>Target Format: <strong className="text-success">WEBP</strong></span>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={!convertedUrl || isProcessing}
                    className="w-full py-3 min-h-11 px-4 bg-primary hover:opacity-90 disabled:opacity-50 text-white font-medium text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download WebP Image
                  </button>
                </div>
              </div>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
