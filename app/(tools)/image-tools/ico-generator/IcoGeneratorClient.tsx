"use client";

import { useState, useEffect, useCallback } from "react";
import { loadAny, encodeIco } from "@/src/format-utils";
import { useObjectUrlManager, useAsyncSafeState } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { formatError } from "@/src/lib/formatError";
import { m, AnimatePresence } from "framer-motion";
import {
  Download,
  RotateCcw,
  Maximize2,
  Palette,
  Loader2,
  AlertCircle,
  ImageIcon,
  Check,
  Scaling,
  Layers,
  Info,
} from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

export type IcoSize = 16 | 32 | 48 | 64 | 128 | 256;

export interface IcoSizeOption {
  size: IcoSize;
  label: string;
  desc: string;
}

const ICO_SIZES: IcoSizeOption[] = [
  { size: 16, label: "16×16", desc: "Small Favicon" },
  { size: 32, label: "32×32", desc: "Standard Icon / Favicon" },
  { size: 48, label: "48×48", desc: "Desktop Icon" },
  { size: 64, label: "64×64", desc: "High DPI Favicon" },
  { size: 128, label: "128×128", desc: "Large App Icon" },
  { size: 256, label: "256×256", desc: "HD Windows Icon" },
];

export type FitMode = "contain" | "cover" | "stretch";

const FIT_MODES: { mode: FitMode; label: string; desc: string }[] = [
  { mode: "contain", label: "Fit / Contain", desc: "Preserve aspect ratio with padding" },
  { mode: "cover", label: "Crop / Cover", desc: "Fill square by cropping center" },
  { mode: "stretch", label: "Stretch", desc: "Scale directly to square size" },
];

const COLOR_PRESETS = [
  { label: "Transparent", value: "transparent" },
  { label: "White", value: "#ffffff" },
  { label: "Black", value: "#000000" },
  { label: "Slate", value: "#0f172a" },
  { label: "Blue", value: "#2563eb" },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export default function IcoGeneratorClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();

  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [origDimensions, setOrigDimensions] = useState<{ width: number; height: number } | null>(null);

  const [selectedSize, setSelectedSize] = useState<IcoSize>(32);
  const [fitMode, setFitMode] = useState<FitMode>("contain");
  const [bgColor, setBgColor] = useState<string>("transparent");

  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useAsyncSafeState(false);
  const [error, setError] = useState<string | null>(null);

  // File Upload Handler
  const handleFileSelect = async (files: FileList | File[]) => {
    const selected = files instanceof FileList ? files[0] : files[0];
    if (!selected) return;

    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrl) revokeUrl(resultUrl);

    setError(null);
    setFile(selected);
    setResultBlob(null);
    setResultUrl(null);
    setLoadedImg(null);

    const origUrl = createUrl(selected);
    setOriginalUrl(origUrl);

    setIsGenerating(true);
    try {
      const loaded = await loadAny(selected);
      setLoadedImg(loaded);
      setOrigDimensions({ width: loaded.width, height: loaded.height });
    } catch (err) {
      setError(`Failed to load image: ${formatError(err)}`);
    } finally {
      setIsGenerating(false);
    }
  };

  // Generator Function
  const generateIcoImage = useCallback(
    async (img: HTMLImageElement | HTMLCanvasElement, size: IcoSize, mode: FitMode, bg: string) => {
      setIsGenerating(true);
      setError(null);

      try {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { alpha: true });

        if (!ctx) {
          throw new Error("Could not initialize 2D canvas context.");
        }

        ctx.clearRect(0, 0, size, size);

        if (bg !== "transparent") {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, size, size);
        }

        const imgW = img.width;
        const imgH = img.height;

        let dx = 0;
        let dy = 0;
        let dw = size;
        let dh = size;

        if (mode === "contain") {
          const scale = Math.min(size / imgW, size / imgH);
          dw = imgW * scale;
          dh = imgH * scale;
          dx = (size - dw) / 2;
          dy = (size - dh) / 2;
        } else if (mode === "cover") {
          const scale = Math.max(size / imgW, size / imgH);
          dw = imgW * scale;
          dh = imgH * scale;
          dx = (size - dw) / 2;
          dy = (size - dh) / 2;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, dx, dy, dw, dh);

        const icoBlob = await encodeIco(canvas);

        const newUrl = createUrl(icoBlob);
        setResultBlob(icoBlob);
        setResultUrl((prev) => {
          if (prev) revokeUrl(prev);
          return newUrl;
        });
      } catch (err) {
        setError(`ICO generation failed: ${formatError(err)}`);
      } finally {
        setIsGenerating(false);
      }
    },
    [createUrl, revokeUrl, setIsGenerating]
  );

  // Trigger ICO generation whenever loaded image or settings change
  useEffect(() => {
    if (loadedImg) {
      generateIcoImage(loadedImg, selectedSize, fitMode, bgColor);
    }
  }, [loadedImg, selectedSize, fitMode, bgColor, generateIcoImage]);

  // Reset tool state
  const handleReset = () => {
    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrl) revokeUrl(resultUrl);
    setFile(null);
    setOriginalUrl(null);
    setLoadedImg(null);
    setOrigDimensions(null);
    setResultBlob(null);
    setResultUrl(null);
    setError(null);
  };

  // Download ICO
  const handleDownload = () => {
    if (!resultUrl || !file) return;
    const baseName = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
    const downloadName = `${baseName}_${selectedSize}x${selectedSize}.ico`;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <ToolWorkspace
      layout={file ? "split" : "stacked"}
      input={
        !file ? (
          <m.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <DropZone
              onFilesSelected={handleFileSelect}
              accept="image/*"
              title="Drop your image here to create an ICO file"
              subtitle="Supports PNG, JPG, WebP, AVIF, HEIC, TIFF, BMP, GIF"
            />
          </m.div>
        ) : null
      }
      optionsPanel={
        file ? (
          <m.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-5"
          >
            {/* Header with Change File */}
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue" aria-hidden="true" />
                <span className="font-semibold text-sm">Icon Settings</span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-medium text-text-muted hover:text-text transition-colors flex items-center gap-1.5 px-3 min-h-11 rounded-lg bg-surface border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Change Image
              </button>
            </div>

            {/* Size Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-blue" aria-hidden="true" />
                Icon Size
              </p>
              <div className="grid grid-cols-3 gap-2">
                {ICO_SIZES.map((option) => (
                  <button
                    key={option.size}
                    type="button"
                    onClick={() => setSelectedSize(option.size)}
                    aria-pressed={selectedSize === option.size}
                    className={`p-2.5 min-h-11 rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      selectedSize === option.size
                        ? "bg-blue/10 border-blue text-blue font-semibold shadow-sm"
                        : "bg-surface border-border hover:border-blue/50 text-text"
                    }`}
                  >
                    <div className="text-sm font-bold tabular-nums">{option.label}</div>
                    <div className="text-xs text-text-muted truncate">{option.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Fit Mode Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                <Scaling className="w-3.5 h-3.5 text-blue" aria-hidden="true" />
                Scaling / Fit Mode
              </p>
              <div className="grid grid-cols-3 gap-2">
                {FIT_MODES.map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => setFitMode(item.mode)}
                    aria-pressed={fitMode === item.mode}
                    className={`p-2 min-h-11 rounded-xl border text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      fitMode === item.mode
                        ? "bg-blue/10 border-blue text-blue font-semibold shadow-sm"
                        : "bg-surface border-border hover:border-blue/50 text-text"
                    }`}
                  >
                    <div className="text-xs font-medium">{item.label}</div>
                  </button>
                ))}
              </div>
              <p className="text-xs text-text-muted flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-text-muted shrink-0" aria-hidden="true" />
                {FIT_MODES.find((m) => m.mode === fitMode)?.desc}
              </p>
            </div>

            {/* Background Color Option */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-blue" aria-hidden="true" />
                Background Fill
              </p>
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setBgColor(preset.value)}
                    aria-pressed={bgColor === preset.value}
                    className={`px-3 min-h-11 text-xs rounded-lg border transition-all flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      bgColor === preset.value
                        ? "bg-blue/10 border-blue text-blue font-semibold"
                        : "bg-surface border-border hover:border-blue/40 text-text"
                    }`}
                  >
                    {preset.value !== "transparent" ? (
                      <span
                        className="w-3 h-3 rounded-full border border-border inline-block"
                        style={{ backgroundColor: preset.value }}
                        aria-hidden="true"
                      />
                    ) : (
                      <span aria-hidden="true" className="w-3 h-3 rounded-full border border-border inline-block bg-[linear-gradient(45deg,#ccc_25%,transparent_25%),linear-gradient(-45deg,#ccc_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#ccc_75%),linear-gradient(-45deg,transparent_75%,#ccc_75%)] bg-[length:6px_6px]" />
                    )}
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </m.div>
        ) : null
      }
      output={
        file ? (
          <m.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-5 flex flex-col h-full"
          >
            {/* Error banner */}
            <AnimatePresence>
              {error && (
                <m.div
                  role="alert"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  className="p-3.5 rounded-xl bg-error/10 border border-error/20 text-error text-sm flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </m.div>
              )}
            </AnimatePresence>

            {/* Preview Card */}
            <div className="flex-1 flex flex-col justify-between space-y-6" aria-live="polite">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <span className="font-semibold text-sm flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-blue" aria-hidden="true" />
                    Preview &amp; Output
                  </span>
                  {resultBlob && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-medium flex items-center gap-1">
                      <Check className="w-3 h-3" aria-hidden="true" /> Ready
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Original Image Info */}
                  <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
                    <div className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                      Original Image
                    </div>
                    {originalUrl && (
                      <div className="w-full h-32 rounded-lg border border-border/60 bg-[linear-gradient(45deg,#f0f0f0_25%,transparent_25%),linear-gradient(-45deg,#f0f0f0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f0f0f0_75%),linear-gradient(-45deg,transparent_75%,#f0f0f0_75%)] dark:bg-[linear-gradient(45deg,#222_25%,transparent_25%),linear-gradient(-45deg,#222_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#222_75%),linear-gradient(-45deg,transparent_75%,#222_75%)] bg-[length:12px_12px] flex items-center justify-center p-2 overflow-hidden">
                        <img
                          src={originalUrl}
                          alt="Original"
                          className="max-h-full max-w-full object-contain rounded"
                        />
                      </div>
                    )}
                    <div className="text-xs space-y-1 text-text-muted tabular-nums">
                      <div className="font-medium text-text truncate">{file.name}</div>
                      <div>Size: {formatBytes(file.size)}</div>
                      {origDimensions && (
                        <div>
                          Dimensions: {origDimensions.width} × {origDimensions.height} px
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Generated ICO Preview */}
                  <div className="p-4 rounded-xl bg-surface border border-border space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-semibold text-text-muted uppercase tracking-wider tabular-nums">
                        Generated ICO ({selectedSize}×{selectedSize})
                      </div>
                      <div className="mt-3 w-full h-32 rounded-lg border border-border/60 bg-[linear-gradient(45deg,#f0f0f0_25%,transparent_25%),linear-gradient(-45deg,#f0f0f0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f0f0f0_75%),linear-gradient(-45deg,transparent_75%,#f0f0f0_75%)] dark:bg-[linear-gradient(45deg,#222_25%,transparent_25%),linear-gradient(-45deg,#222_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#222_75%),linear-gradient(-45deg,transparent_75%,#222_75%)] bg-[length:12px_12px] flex items-center justify-center p-2 relative overflow-hidden">
                        {isGenerating ? (
                          <div className="flex flex-col items-center gap-2 text-text-muted text-xs">
                            <Loader2 className="w-5 h-5 animate-spin text-blue" aria-hidden="true" />
                            <span>Encoding ICO...</span>
                          </div>
                        ) : resultUrl ? (
                          <div className="flex flex-col items-center gap-2">
                            {/* Actual pixel size view + zoomed view */}
                            <img
                              src={resultUrl}
                              alt="Generated ICO Preview"
                              className="max-h-24 max-w-24 object-contain shadow-sm"
                              style={{ imageRendering: selectedSize <= 32 ? "pixelated" : "auto" }}
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-text-muted">No preview available</span>
                        )}
                      </div>
                    </div>

                    <div className="text-xs space-y-1 text-text-muted tabular-nums">
                      <div className="font-medium text-text">
                        Format: ICO (Windows Icon)
                      </div>
                      <div>Dimensions: {selectedSize} × {selectedSize} px</div>
                      {resultBlob && <div>File Size: {formatBytes(resultBlob.size)}</div>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Download Button */}
              <button
                type="button"
                onClick={handleDownload}
                disabled={!resultUrl || isGenerating}
                className="w-full min-h-11 py-3 px-4 rounded-xl bg-blue hover:bg-blue-dark disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Generating ICO...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download {selectedSize}×{selectedSize} .ico
                  </>
                )}
              </button>
            </div>
          </m.div>
        ) : null
      }
    />
  );
}
