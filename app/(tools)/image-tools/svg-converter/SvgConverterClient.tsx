"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { m } from "framer-motion";
import {
  Download,
  RotateCcw,
  Loader2,
  FileCode,
  Lock,
  Unlock,
  AlertCircle,
  ImageIcon,
  Maximize2,
  Palette,
  Sliders,
  Scaling,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Code2,
  Info,
} from "lucide-react";
import { useObjectUrlManager, useAsyncSafeState } from "@/src/lib/hooks";
import { formatError } from "@/src/lib/formatError";
import { loadAny } from "@/src/format-utils";
import { formatBytes, downloadBlob } from "@/src/utils";
import { blobManager } from "@/src/lib/blob-manager";
import { optimizeSvgMarkup } from "@/src/lib/svg-optimizer";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { CopyButton } from "@/components/ui/CopyButton";

const PRESET_SCALES = [
  { label: "0.5×", factor: 0.5 },
  { label: "1×", factor: 1.0 },
  { label: "2×", factor: 2.0 },
  { label: "4×", factor: 4.0 },
];

const PRESET_SIZES = [512, 1024, 2048, 4096];

const COLOR_PRESETS = [
  { label: "Transparent", value: "transparent" },
  { label: "White", value: "#ffffff" },
  { label: "Black", value: "#000000" },
  { label: "Dark Gray", value: "#1e293b" },
  { label: "Slate", value: "#f8fafc" },
];

const PRECISION_OPTIONS = [0, 1, 2, 3, 4, 5, 6] as const;

export default function SvgConverterClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();

  // File state
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [origWidth, setOrigWidth] = useState<number>(0);
  const [origHeight, setOrigHeight] = useState<number>(0);
  const [svgContentText, setSvgContentText] = useState<string | null>(null);

  // Target dimension state
  const [targetWidth, setTargetWidth] = useState<string>("");
  const [targetHeight, setTargetHeight] = useState<string>("");
  const [lockRatio, setLockRatio] = useState<boolean>(true);
  const [bgColor, setBgColor] = useState<string>("transparent");

  // SVG optimization options
  const [stripComments, setStripComments] = useState<boolean>(true);
  const [stripMetadata, setStripMetadata] = useState<boolean>(true);
  const [stripEditorAttrs, setStripEditorAttrs] = useState<boolean>(true);
  const [roundPrecision, setRoundPrecision] = useState<number>(2);

  // Output / processing state
  const [isProcessing, setIsProcessing] = useAsyncSafeState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load SVG file
  const handleFileSelect = async (files: FileList | File[]) => {
    const selected = files instanceof FileList ? files[0] : files[0];
    if (!selected) return;

    // Reset previous object URLs
    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }

    setError(null);
    setResultBlob(null);
    setResultUrl(null);
    setFile(selected);

    const url = createUrl(selected);
    setOriginalUrl(url);

    try {
      setIsProcessing(true);
      // Read SVG text content for crisp high-res rasterization and dimension fallback
      let textContent: string | null = null;
      try {
        textContent = await selected.text();
        setSvgContentText(textContent);
      } catch {
        setSvgContentText(null);
      }

      // Load image via loadAny utility
      const loaded = await loadAny(selected);
      setLoadedImage(loaded);

      let w = "naturalWidth" in loaded ? loaded.naturalWidth : loaded.width;
      let h = "naturalHeight" in loaded ? loaded.naturalHeight : loaded.height;

      // Fallback dimension extraction from SVG DOM if natural dimensions missing or 0
      if ((!w || !h || w === 0 || h === 0) && textContent) {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(textContent, "image/svg+xml");
          const svgEl = doc.querySelector("svg");
          if (svgEl) {
            const viewBox = svgEl.getAttribute("viewBox");
            if (viewBox) {
              const parts = viewBox.trim().split(/[\s,]+/).map(Number);
              if (parts.length === 4 && parts[2]! > 0 && parts[3]! > 0) {
                w = parts[2]!;
                h = parts[3]!;
              }
            }
            if ((!w || !h) && svgEl.hasAttribute("width") && svgEl.hasAttribute("height")) {
              const attrW = parseFloat(svgEl.getAttribute("width") || "");
              const attrH = parseFloat(svgEl.getAttribute("height") || "");
              if (attrW > 0 && attrH > 0) {
                w = attrW;
                h = attrH;
              }
            }
          }
        } catch {
          // ignore parsing error
        }
      }

      if (!w || !h || w === 0 || h === 0) {
        w = 800;
        h = 800;
      }

      const intW = Math.round(w);
      const intH = Math.round(h);

      setOrigWidth(intW);
      setOrigHeight(intH);
      setTargetWidth(String(intW));
      setTargetHeight(String(intH));
    } catch (err) {
      setError(formatError(err || "Failed to parse SVG file."));
    } finally {
      setIsProcessing(false);
    }
  };

  // Target width handler
  const handleWidthChange = (val: string) => {
    setTargetWidth(val);
    if (lockRatio && origWidth > 0 && origHeight > 0 && val) {
      const parsedW = parseInt(val, 10);
      if (!isNaN(parsedW) && parsedW > 0) {
        setTargetHeight(String(Math.round((parsedW * origHeight) / origWidth)));
      }
    }
  };

  // Target height handler
  const handleHeightChange = (val: string) => {
    setTargetHeight(val);
    if (lockRatio && origWidth > 0 && origHeight > 0 && val) {
      const parsedH = parseInt(val, 10);
      if (!isNaN(parsedH) && parsedH > 0) {
        setTargetWidth(String(Math.round((parsedH * origWidth) / origHeight)));
      }
    }
  };

  // Apply Quick Scale (e.g. 0.5x, 1x, 2x, 4x)
  const applyScale = (factor: number) => {
    if (origWidth > 0 && origHeight > 0) {
      setTargetWidth(String(Math.round(origWidth * factor)));
      setTargetHeight(String(Math.round(origHeight * factor)));
    }
  };

  // Apply Quick Size (e.g. 512, 1024, 2048, 4096)
  const applyPresetWidth = (w: number) => {
    setTargetWidth(String(w));
    if (lockRatio && origWidth > 0 && origHeight > 0) {
      setTargetHeight(String(Math.round((w * origHeight) / origWidth)));
    }
  };

  // Rasterize SVG to Canvas and export PNG
  const rasterizeSvg = useCallback(async () => {
    if (!file || !loadedImage) return;

    const w = parseInt(targetWidth, 10);
    const h = parseInt(targetHeight, 10);

    if (isNaN(w) || isNaN(h) || w <= 0 || h <= 0) {
      setError("Please specify valid positive width and height dimensions.");
      return;
    }
    if (w > 16384 || h > 16384) {
      setError("Dimensions exceed 16384 px browser canvas limit. Please choose a smaller size.");
      return;
    }

    try {
      setIsProcessing(true);
      setError(null);

      // Brief tick for smooth UI transition
      await new Promise((r) => setTimeout(r, 40));

      let imgElement: HTMLImageElement | HTMLCanvasElement = loadedImage;
      let tempObjectUrl: string | null = null;

      // Crisp vector scaling: modify SVG text width/height if available for vector crispness
      if (svgContentText) {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(svgContentText, "image/svg+xml");
          const svgEl = doc.querySelector("svg");
          if (svgEl) {
            if (!svgEl.hasAttribute("viewBox")) {
              const ow = origWidth || w;
              const oh = origHeight || h;
              svgEl.setAttribute("viewBox", `0 0 ${ow} ${oh}`);
            }
            svgEl.setAttribute("width", `${w}`);
            svgEl.setAttribute("height", `${h}`);

            const serializer = new XMLSerializer();
            const modifiedText = serializer.serializeToString(doc);
            const blob = new Blob([modifiedText], { type: "image/svg+xml;charset=utf-8" });
            tempObjectUrl = blobManager.create(blob);

            const scaledImg = new Image();
            await new Promise<void>((res, rej) => {
              scaledImg.onload = () => res();
              scaledImg.onerror = rej;
              scaledImg.src = tempObjectUrl!;
            });

            imgElement = scaledImg;
          }
        } catch {
          // Fall back to original loadedImage
          imgElement = loadedImage;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not initialize 2D canvas context.");

      ctx.clearRect(0, 0, w, h);

      // Apply background color if not transparent
      if (bgColor !== "transparent") {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.drawImage(imgElement, 0, 0, w, h);

      if (tempObjectUrl) {
        blobManager.revoke(tempObjectUrl);
      }

      const pngBlob = await new Promise<Blob | null>((res) =>
        canvas.toBlob((b) => res(b), "image/png")
      );

      if (!pngBlob) throw new Error("Failed to export PNG blob from canvas.");

      if (resultUrlRef.current) {
        revokeUrl(resultUrlRef.current);
      }

      const url = createUrl(pngBlob);
      resultUrlRef.current = url;
      setResultBlob(pngBlob);
      setResultUrl(url);
    } catch (err) {
      setError(formatError(err || "Failed to convert SVG to PNG."));
    } finally {
      setIsProcessing(false);
    }
  }, [
    file,
    loadedImage,
    targetWidth,
    targetHeight,
    svgContentText,
    origWidth,
    origHeight,
    bgColor,
    createUrl,
    revokeUrl,
    setIsProcessing,
  ]);

  // Re-rasterize when dimensions or background change
  useEffect(() => {
    if (file && loadedImage && targetWidth && targetHeight) {
      const timeout = setTimeout(() => {
        rasterizeSvg();
      }, 150);
      return () => clearTimeout(timeout);
    }
  }, [targetWidth, targetHeight, bgColor, file, loadedImage, rasterizeSvg]);

  // Reset tool
  const handleReset = () => {
    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }

    setFile(null);
    setOriginalUrl(null);
    setLoadedImage(null);
    setSvgContentText(null);
    setOrigWidth(0);
    setOrigHeight(0);
    setTargetWidth("");
    setTargetHeight("");
    setResultBlob(null);
    setResultUrl(null);
    setError(null);
  };

  // Download converted PNG file
  const handleDownload = () => {
    if (!resultUrl || !file) return;
    const baseName = file.name.replace(/\.svg$/i, "");
    const filename = `${baseName}-${targetWidth}x${targetHeight}.png`;
    downloadBlob(resultUrl, filename);
  };

  // Optimize SVG markup & run heuristic security audit
  const optimizeResult = useMemo(() => {
    if (!svgContentText) return null;
    return optimizeSvgMarkup(svgContentText, {
      stripComments,
      stripMetadata,
      stripEditorAttrs,
      roundPrecision,
    });
  }, [svgContentText, stripComments, stripMetadata, stripEditorAttrs, roundPrecision]);

  const auditSummary = useMemo(() => {
    if (!optimizeResult) {
      return { highCount: 0, mediumCount: 0, infoCount: 0, hasElevated: false };
    }
    let highCount = 0;
    let mediumCount = 0;
    let infoCount = 0;
    for (const finding of optimizeResult.findings) {
      if (finding.severity === "high") highCount += 1;
      else if (finding.severity === "medium") mediumCount += 1;
      else infoCount += 1;
    }
    return {
      highCount,
      mediumCount,
      infoCount,
      hasElevated: highCount > 0 || mediumCount > 0,
    };
  }, [optimizeResult]);

  const handlePrecisionChange = useCallback((value: string) => {
    const parsed = Number.parseInt(value, 10);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 6) {
      setRoundPrecision(parsed);
    }
  }, []);

  const handleDownloadSvg = useCallback(() => {
    if (!optimizeResult || !file || !optimizeResult.optimized) return;
    const baseName = file.name.replace(/\.svg$/i, "") || "image";
    const blob = new Blob([optimizeResult.optimized], {
      type: "image/svg+xml;charset=utf-8",
    });
    blobManager.download(blob, `${baseName}.optimized.svg`);
  }, [optimizeResult, file]);

  return (
    <ToolWorkspace
      layout={file ? "split" : "stacked"}
      input={
        !file ? (
          <div className="w-full">
            <DropZone
              onFilesSelected={handleFileSelect}
              accept=".svg,image/svg+xml"
              title="Drop SVG file here or click to browse"
              description="Supports vector SVG files (.svg)"
              icon={<FileCode className="w-12 h-12 text-blue mx-auto" />}
              className="py-16"
            />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-text-3 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-primary" aria-hidden="true" />
                Target Export Dimensions
              </span>
              <button
                type="button"
                aria-pressed={lockRatio}
                onClick={() => setLockRatio(!lockRatio)}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-11 rounded-lg text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                  lockRatio
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "bg-bg text-text-muted border border-border hover:text-text-3"
                }`}
                title={lockRatio ? "Aspect ratio locked" : "Aspect ratio unlocked"}
              >
                {lockRatio ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : <Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{lockRatio ? "Locked Ratio" : "Unlocked"}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <ToolInput
                id="svg-target-width"
                label="Width (px)"
                type="number"
                value={targetWidth}
                onChange={handleWidthChange}
                placeholder="800"
              />
              <ToolInput
                id="svg-target-height"
                label="Height (px)"
                type="number"
                value={targetHeight}
                onChange={handleHeightChange}
                placeholder="600"
              />
            </div>

            {/* Quick Scale Presets */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-text-3 flex items-center gap-1.5">
                <Scaling className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Scale Multiplier
              </span>
              <div className="grid grid-cols-4 gap-2">
                {PRESET_SCALES.map((ps) => (
                  <button
                    key={ps.label}
                    type="button"
                    onClick={() => applyScale(ps.factor)}
                    className="py-2.5 min-h-11 px-3 bg-bg hover:bg-surface border border-border hover:border-primary/50 rounded-xl text-xs font-bold tabular-nums text-text-2 hover:text-primary transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {ps.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Resolution Presets */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-text-3 flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Preset Widths
              </span>
              <div className="grid grid-cols-4 gap-2">
                {PRESET_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => applyPresetWidth(sz)}
                    className="py-2.5 min-h-11 px-3 bg-bg hover:bg-surface border border-border hover:border-primary/50 rounded-xl text-xs font-bold tabular-nums text-text-2 hover:text-primary transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {sz}px
                  </button>
                ))}
              </div>
            </div>
          </div>
        )
      }
      optionsPanel={
        file ? (
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-text-3 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-primary" aria-hidden="true" />
                  Canvas Background
                </span>
                <span className="text-xs font-mono font-semibold text-text-3 uppercase">
                  {bgColor}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Canvas background color">
                {COLOR_PRESETS.map((c) => {
                  const isSelected = bgColor.toLowerCase() === c.value.toLowerCase();
                  return (
                    <button
                      key={c.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setBgColor(c.value)}
                      className={`flex items-center gap-2 px-3 py-2 min-h-11 rounded-xl border text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        isSelected
                          ? "bg-primary text-white border-primary shadow-sm"
                          : "bg-bg border-border text-text-3 hover:border-primary/50"
                      }`}
                    >
                      {c.value === "transparent" ? (
                        <div className="w-4 h-4 rounded border border-border bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:6px_6px]" />
                      ) : (
                        <div
                          className="w-4 h-4 rounded border border-border/50"
                          style={{ backgroundColor: c.value }}
                        />
                      )}
                      <span>{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!resultUrl || isProcessing}
                className="w-full sm:flex-1 py-4 min-h-11 px-6 bg-primary text-white font-bold rounded-xl shadow-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Rasterizing...
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    Download PNG
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto py-4 px-6 bg-bg border border-border text-text-3 font-semibold rounded-xl hover:bg-surface hover:text-text flex items-center justify-center gap-2 transition-all text-base"
              >
                <RotateCcw className="w-5 h-5" />
                Change File
              </button>
            </div>
          </div>
        ) : null
      }
      output={
        file ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2 font-bold text-sm text-text">
                <ImageIcon className="w-4 h-4 text-primary" aria-hidden="true" />
                PNG Result Preview
              </div>
              {isProcessing && (
                <div role="status" aria-live="polite" className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Rendering Canvas...
                </div>
              )}
            </div>

            {/* Info stats banner */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-bg border border-border rounded-xl text-xs tabular-nums">
              <div>
                <span className="text-text-muted font-medium block">Original SVG</span>
                <span className="font-bold text-text text-sm">
                  {origWidth} × {origHeight} px
                </span>
                {file && <span className="text-text-muted block mt-0.5">{formatBytes(file.size)}</span>}
              </div>

              <div className="border-l border-border pl-3">
                <span className="text-text-muted font-medium block">Rasterized PNG</span>
                <span className="font-bold text-primary text-sm">
                  {targetWidth && targetHeight ? `${targetWidth} × ${targetHeight} px` : "Calculating..."}
                </span>
                {resultBlob && (
                  <span className="text-text-muted block mt-0.5">{formatBytes(resultBlob.size)}</span>
                )}
              </div>
            </div>

            {/* Live Preview Display */}
            <div className="relative min-h-[320px] max-h-[520px] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] rounded-xl border border-border p-4 flex items-center justify-center overflow-hidden">
              {isProcessing && (
                <div className="absolute inset-0 bg-surface/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-content">
                  <Loader2 className="w-8 h-8 text-primary animate-spin" aria-hidden="true" />
                  <span className="text-xs font-bold text-text-3">Rasterizing Vector...</span>
                </div>
              )}

              {resultUrl ? (
                <m.img
                  key={resultUrl}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  src={resultUrl}
                  alt="Rasterized PNG Preview"
                  className="max-h-[480px] w-auto h-auto object-contain rounded-lg shadow-md border border-border/50"
                />
              ) : originalUrl ? (
                <img
                  src={originalUrl}
                  alt="SVG Original"
                  className="max-h-[480px] w-auto h-auto object-contain rounded-lg opacity-60"
                />
              ) : (
                <div className="text-center text-text-muted py-12">
                  <FileCode className="w-12 h-12 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-medium">Upload an SVG file to start</p>
                </div>
              )}
            </div>
          </div>
        ) : null
      }
      infoPanel={
        <div className="w-full min-w-0 max-w-full space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 min-w-0">
            <PrivacyBadge message="100% Client-Side Conversion — SVG vector rendered locally" />
          </div>

          {/* Error Notice */}
          {error && (
            <m.div
              role="alert"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 p-4 bg-error/10 border border-error/20 text-error rounded-xl text-sm min-w-0"
            >
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{error}</span>
            </m.div>
          )}

          {/* Optimize & Security Audit */}
          {optimizeResult && (
            <section
              aria-labelledby="svg-optimize-heading"
              className="bg-surface border border-border p-3.5 sm:p-6 rounded-2xl sm:rounded-4xl shadow-sm space-y-5 min-w-0 w-full max-w-full overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <h2
                    id="svg-optimize-heading"
                    className="text-sm font-bold text-text truncate"
                  >
                    Optimize &amp; Security Audit
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 ${
                    auditSummary.highCount > 0
                      ? "bg-error/10 border-error/30 text-danger-text"
                      : auditSummary.mediumCount > 0
                        ? "bg-warn/10 border-warn/30 text-warning-text"
                        : "bg-success/10 border-success/30 text-success"
                  }`}
                >
                  {auditSummary.hasElevated ? (
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {auditSummary.hasElevated
                      ? `${optimizeResult.findings.length} warning${optimizeResult.findings.length === 1 ? "" : "s"}`
                      : "No obvious risks"}
                  </span>
                </span>
              </div>

              {/* Interactive Optimizer Options */}
              <div className="space-y-3 min-w-0">
                <span className="text-xs font-bold uppercase tracking-widest text-text-3 block">
                  Optimization Options
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
                  <label className="flex items-start gap-2.5 min-h-11 px-3 py-2.5 rounded-xl bg-bg border border-border hover:border-primary/50 cursor-pointer min-w-0 transition-colors">
                    <input
                      type="checkbox"
                      checked={stripComments}
                      onChange={(e) => setStripComments(e.target.checked)}
                      className="mt-0.5 w-4 h-4 shrink-0 rounded-sm accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                    <span className="min-w-0 text-xs leading-snug">
                      <span className="font-semibold text-text block">Strip comments</span>
                      <span className="text-text-3 block font-mono">{"<!-- ... -->"}</span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 min-h-11 px-3 py-2.5 rounded-xl bg-bg border border-border hover:border-primary/50 cursor-pointer min-w-0 transition-colors">
                    <input
                      type="checkbox"
                      checked={stripMetadata}
                      onChange={(e) => setStripMetadata(e.target.checked)}
                      className="mt-0.5 w-4 h-4 shrink-0 rounded-sm accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                    <span className="min-w-0 text-xs leading-snug">
                      <span className="font-semibold text-text block">Strip metadata</span>
                      <span className="text-text-3 block font-mono">metadata, title, desc</span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 min-h-11 px-3 py-2.5 rounded-xl bg-bg border border-border hover:border-primary/50 cursor-pointer min-w-0 transition-colors">
                    <input
                      type="checkbox"
                      checked={stripEditorAttrs}
                      onChange={(e) => setStripEditorAttrs(e.target.checked)}
                      className="mt-0.5 w-4 h-4 shrink-0 rounded-sm accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                    <span className="min-w-0 text-xs leading-snug">
                      <span className="font-semibold text-text block">Strip editor attrs</span>
                      <span className="text-text-3 block font-mono">inkscape, figma, data-name</span>
                    </span>
                  </label>

                  <div className="flex flex-col justify-center gap-1 min-h-11 px-3 py-2 rounded-xl bg-bg border border-border min-w-0">
                    <label
                      htmlFor="svg-round-precision"
                      className="text-xs font-semibold text-text"
                    >
                      Round precision
                    </label>
                    <select
                      id="svg-round-precision"
                      value={roundPrecision}
                      onChange={(e) => handlePrecisionChange(e.target.value)}
                      className="w-full min-h-11 px-2.5 py-1.5 rounded-lg bg-surface border border-border text-xs font-semibold tabular-nums text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      {PRECISION_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p} decimal place{p === 1 ? "" : "s"}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-xs text-text-3">
                  XML prolog, DOCTYPE, and redundant whitespace are stripped automatically. Decimals with 4+ fractional digits are rounded to {roundPrecision} place{roundPrecision === 1 ? "" : "s"}.
                </p>
              </div>

              {/* Optimization & Geometry Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 min-w-0 tabular-nums">
                <div className="min-w-0 max-w-full rounded-xl bg-bg border border-border p-3">
                  <span className="text-xs text-text-3 block truncate">Original</span>
                  <span className="text-sm font-bold text-text block break-words">
                    {optimizeResult.originalBytes.toLocaleString()} B
                  </span>
                  <span className="text-xs text-text-3 block truncate">
                    {formatBytes(optimizeResult.originalBytes)}
                  </span>
                </div>

                <div className="min-w-0 max-w-full rounded-xl bg-bg border border-border p-3">
                  <span className="text-xs text-text-3 block truncate">Optimized</span>
                  <span className="text-sm font-bold text-primary block break-words">
                    {optimizeResult.optimizedBytes.toLocaleString()} B
                  </span>
                  <span className="text-xs text-text-3 block truncate">
                    {formatBytes(optimizeResult.optimizedBytes)}
                  </span>
                </div>

                <div className="min-w-0 max-w-full rounded-xl bg-bg border border-border p-3">
                  <span className="text-xs text-text-3 block truncate">Savings</span>
                  <span className="text-sm font-bold text-success block break-words">
                    {optimizeResult.savedBytes.toLocaleString()} B
                  </span>
                  <span className="text-xs text-text-3 block truncate">
                    {optimizeResult.savedPercent}% smaller
                  </span>
                </div>

                <div className="min-w-0 max-w-full rounded-xl bg-bg border border-border p-3">
                  <span className="text-xs text-text-3 block truncate">viewBox</span>
                  <span
                    className={`text-sm font-bold block ${
                      optimizeResult.stats.hasViewBox ? "text-success" : "text-warning-text"
                    }`}
                  >
                    {optimizeResult.stats.hasViewBox ? "Present" : "Missing"}
                  </span>
                </div>

                <div className="min-w-0 max-w-full rounded-xl bg-bg border border-border p-3">
                  <span className="text-xs text-text-3 block truncate">{"<path>"} count</span>
                  <span className="text-sm font-bold text-text block">
                    {optimizeResult.stats.pathCount.toLocaleString()}
                  </span>
                </div>

                <div className="min-w-0 max-w-full rounded-xl bg-bg border border-border p-3">
                  <span className="text-xs text-text-3 block truncate">Shape count</span>
                  <span className="text-sm font-bold text-text block">
                    {optimizeResult.stats.shapeCount.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Security Audit Findings */}
              {auditSummary.hasElevated ? (
                <div
                  role="alert"
                  className={`rounded-xl border p-3.5 sm:p-4 space-y-3 min-w-0 ${
                    auditSummary.highCount > 0
                      ? "bg-error/10 border-error/25"
                      : "bg-warn/10 border-warn/25"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ShieldAlert
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        auditSummary.highCount > 0 ? "text-danger-text" : "text-warning-text"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-1">
                      <p
                        className={`text-sm font-bold ${
                          auditSummary.highCount > 0 ? "text-danger-text" : "text-warning-text"
                        }`}
                      >
                        Security audit flagged {optimizeResult.findings.length} potential issue
                        {optimizeResult.findings.length === 1 ? "" : "s"} in source SVG
                      </p>
                      <p className="text-xs text-text-2 break-words">
                        Optimizer does not strip scripts, event handlers, or external references. Never inject untrusted SVG markup into the DOM without proper sanitization.
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-2 min-w-0">
                    {optimizeResult.findings.map((finding) => (
                      <li
                        key={finding.code}
                        className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 p-2.5 rounded-lg bg-surface/90 border border-border text-xs min-w-0"
                      >
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold uppercase tracking-wide border ${
                              finding.severity === "high"
                                ? "bg-error/15 border-error/30 text-danger-text"
                                : finding.severity === "medium"
                                  ? "bg-warn/15 border-warn/30 text-warning-text"
                                  : "bg-elevated border-border text-text-2"
                            }`}
                          >
                            {finding.severity}
                          </span>
                          <code className="font-mono text-text-3">{finding.code}</code>
                        </div>
                        <span className="text-text min-w-0 break-words">{finding.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-success/25 bg-success/10 p-3.5 sm:p-4 space-y-2 min-w-0"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ShieldCheck className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-bold text-success">
                        No obvious script/external-ref findings detected
                      </p>
                      <p className="text-xs text-text-2 break-words">
                        Static regex check only — this cannot guarantee complete XSS safety. Always sanitize untrusted SVGs before inline DOM rendering.
                      </p>
                    </div>
                  </div>
                  {optimizeResult.findings.length > 0 && (
                    <ul className="space-y-1.5 pt-1 min-w-0">
                      {optimizeResult.findings.map((finding) => (
                        <li
                          key={finding.code}
                          className="flex items-start gap-2 text-xs text-text-2 min-w-0"
                        >
                          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-text-3" aria-hidden="true" />
                          <span className="min-w-0 break-words">
                            <code className="font-mono text-text-3 mr-1.5">{finding.code}</code>
                            {finding.message}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Optimized SVG Markup Output (plain text only — never raw HTML) */}
              <div className="space-y-3 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-text-3 min-w-0">
                    <Code2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <label htmlFor="svg-optimized-output" className="truncate">
                      Optimized SVG Markup (Read-Only)
                    </label>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
                    <CopyButton
                      text={optimizeResult.optimized}
                      label="Copy Optimized SVG"
                      disabled={!optimizeResult.optimized}
                      className="w-full sm:w-auto flex items-center justify-center focus-visible:ring-border-focus"
                    />
                    <button
                      type="button"
                      onClick={handleDownloadSvg}
                      disabled={!optimizeResult.optimized}
                      className="w-full sm:w-auto min-h-11 px-4 py-2 rounded-lg bg-primary text-light-text text-sm font-bold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Download .svg</span>
                    </button>
                  </div>
                </div>

                <textarea
                  id="svg-optimized-output"
                  readOnly
                  value={optimizeResult.optimized}
                  spellCheck={false}
                  rows={8}
                  className="w-full min-w-0 max-w-full rounded-xl border border-border bg-bg-input p-3 sm:p-4 font-mono text-xs leading-relaxed text-text resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
              </div>
            </section>
          )}
        </div>
      }
    />
  );
}
