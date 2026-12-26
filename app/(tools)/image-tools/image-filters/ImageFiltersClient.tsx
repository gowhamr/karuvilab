"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { Download, Loader2, SlidersHorizontal, Eye, BarChart3, RotateCcw, X } from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { EngineLoader } from "@/components/system/EngineLoader";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { logger } from "@/src/lib/logger";
import type { ColorBlindnessType, FilterPreset } from "@/src/lib/image-filters";

type StudioMode = "filter" | "cvd";

interface PresetMeta {
  id: FilterPreset;
  label: string;
  hasSlider: boolean;
  sliderLabel?: string;
  defaultIntensity: number;
}

const FILTER_PRESETS: readonly PresetMeta[] = [
  { id: "grayscale", label: "Grayscale", hasSlider: false, defaultIntensity: 1 },
  { id: "sepia", label: "Sepia", hasSlider: false, defaultIntensity: 1 },
  { id: "invert", label: "Invert", hasSlider: false, defaultIntensity: 1 },
  { id: "duotone", label: "Duotone", hasSlider: false, defaultIntensity: 1 },
  { id: "emboss", label: "Emboss", hasSlider: false, defaultIntensity: 1 },
  { id: "sharpen", label: "Sharpen", hasSlider: false, defaultIntensity: 1 },
  { id: "edge-detect", label: "Edge Detect", hasSlider: false, defaultIntensity: 1 },
  { id: "posterize", label: "Posterize", hasSlider: true, sliderLabel: "Posterization strength", defaultIntensity: 0.75 },
  { id: "threshold", label: "B&W Threshold", hasSlider: true, sliderLabel: "Luminance cutoff", defaultIntensity: 0.5 },
  { id: "vignette", label: "Vignette", hasSlider: true, sliderLabel: "Vignette strength", defaultIntensity: 0.6 },
  { id: "gamma", label: "Gamma", hasSlider: true, sliderLabel: "Gamma curve", defaultIntensity: 0.35 },
  { id: "solarize", label: "Solarize", hasSlider: true, sliderLabel: "Solarize cutoff", defaultIntensity: 0.5 },
  { id: "hue-shift", label: "Hue Shift", hasSlider: true, sliderLabel: "Hue rotation (0°–360°)", defaultIntensity: 0.25 },
  { id: "pixelate", label: "Pixelate", hasSlider: true, sliderLabel: "Block size", defaultIntensity: 0.25 },
  { id: "brightness-contrast", label: "Contrast", hasSlider: true, sliderLabel: "Contrast adjustment", defaultIntensity: 0.7 },
];

const CVD_MODES: readonly { id: ColorBlindnessType; label: string; desc: string }[] = [
  { id: "protanopia", label: "Protanopia", desc: "Red-blind (L-cone deficiency)" },
  { id: "deuteranopia", label: "Deuteranopia", desc: "Green-blind (M-cone deficiency)" },
  { id: "tritanopia", label: "Tritanopia", desc: "Blue-blind (S-cone deficiency)" },
  { id: "achromatopsia", label: "Achromatopsia", desc: "Total color blindness (luminance only)" },
];

export default function ImageFiltersClient() {
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string>("");
  const [resultUrl, setResultUrl] = useState<string>("");
  const [resultExt, setResultExt] = useState<string>("png");
  const [mode, setMode] = useState<StudioMode>("filter");
  const [activeFilter, setActiveFilter] = useState<FilterPreset>("grayscale");
  const [activeCvd, setActiveCvd] = useState<ColorBlindnessType>("deuteranopia");
  const [intensity, setIntensity] = useState<number>(0.6);
  const [compareView, setCompareView] = useState<"processed" | "original">("processed");
  const [histogram, setHistogram] = useState<number[] | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [error, setError] = useState("");

  const { createUrl, revokeUrl } = useObjectUrlManager();
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const checkInit = useCallback(() => {
    return typeof window !== "undefined" && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";
  }, []);

  const currentPreset = useMemo(
    () => FILTER_PRESETS.find((p) => p.id === activeFilter) ?? FILTER_PRESETS[0]!,
    [activeFilter]
  );

  const histogramMax = useMemo(() => {
    if (!histogram || histogram.length === 0) return 1;
    let m = 1;
    for (const v of histogram) {
      if (v > m) m = v;
    }
    return m;
  }, [histogram]);

  const handleSelectFile = useCallback(
    (files: File[]) => {
      const f = files[0];
      if (!f) return;
      abortRef.current?.abort();
      if (originalUrl) revokeUrl(originalUrl);
      if (resultUrl) revokeUrl(resultUrl);
      setFile(f);
      setOriginalUrl(createUrl(f));
      setResultUrl("");
      setHistogram(null);
      setError("");
      setCompareView("processed");
      const outMime = f.type === "image/jpeg" || f.type === "image/webp" ? f.type : "image/png";
      setResultExt(outMime === "image/jpeg" ? "jpg" : outMime === "image/webp" ? "webp" : "png");
    },
    [createUrl, originalUrl, resultUrl, revokeUrl]
  );

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrl) revokeUrl(resultUrl);
    setFile(null);
    setOriginalUrl("");
    setResultUrl("");
    setHistogram(null);
    setError("");
    setProgressMsg("");
  }, [originalUrl, resultUrl, revokeUrl]);

  const runProcessing = useCallback(async () => {
    if (!file) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setProcessing(true);
    setError("");
    setProgressMsg("Reading image buffer...");

    try {
      const mimeType = file.type || "image/png";
      const outMime = mimeType === "image/jpeg" || mimeType === "image/webp" ? mimeType : "image/png";
      const buf = await file.arrayBuffer();
      if (controller.signal.aborted) return;

      const outBuf =
        mode === "filter"
          ? await workerManager.applyImageFilter(
              buf,
              mimeType,
              activeFilter,
              intensity,
              (p) => setProgressMsg(p.message || "Applying filter..."),
              controller.signal
            )
          : await workerManager.simulateColorBlindness(
              buf,
              mimeType,
              activeCvd,
              (p) => setProgressMsg(p.message || "Simulating color vision..."),
              controller.signal
            );

      if (controller.signal.aborted) return;
      const outBlob = new Blob([outBuf], { type: outMime });
      if (resultUrl) revokeUrl(resultUrl);
      setResultUrl(createUrl(outBlob));
      setResultExt(outMime === "image/jpeg" ? "jpg" : outMime === "image/webp" ? "webp" : "png");
      setCompareView("processed");

      // Compute 256-bin luminance histogram on output buffer (separate copy so transfer stays safe)
      setProgressMsg("Computing histogram...");
      const histBuf = await outBlob.arrayBuffer();
      if (controller.signal.aborted) return;
      const bins = await workerManager.generateHistogram(histBuf, outMime, undefined, controller.signal);
      if (!controller.signal.aborted) {
        setHistogram(bins);
      }
      setProgressMsg("");
    } catch (e: unknown) {
      const isAbort = e instanceof Error && (e.name === "AbortError" || e.message === "Task cancelled");
      if (!isAbort) {
        logger.error("Image Filters Studio processing error", {
          toolId: "image-filters",
          action: mode === "filter" ? activeFilter : activeCvd,
          error: e,
        });
        setError(e instanceof Error ? e.message : "Failed to process image.");
      }
      setProgressMsg("");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setProcessing(false);
    }
  }, [activeCvd, activeFilter, createUrl, file, intensity, mode, resultUrl, revokeUrl]);

  const handleSelectFilter = useCallback((preset: PresetMeta) => {
    setMode("filter");
    setActiveFilter(preset.id);
    setIntensity(preset.defaultIntensity);
  }, []);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setProcessing(false);
    setProgressMsg("");
    setError("Operation cancelled.");
  }, []);

  const activePreviewUrl = compareView === "original" || !resultUrl ? originalUrl : resultUrl;
  const downloadName = file
    ? `${file.name.replace(/\.[^.]+$/, "")}-${mode === "filter" ? activeFilter : activeCvd}.${resultExt}`
    : `filtered-image.${resultExt}`;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <EngineLoader
        checkInit={checkInit}
        loadingMessage="Initializing image filter worker..."
        errorMessage="This browser lacks Web Worker or OffscreenCanvas support required for off-thread image filtering."
      >
        {!file ? (
          <DropZone
            onFilesSelected={handleSelectFile}
            accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
            title="Drop an image here or click to select"
            description="Processed locally in a Web Worker (PNG, JPEG, WebP, GIF, BMP). Nothing is uploaded."
            icon={<SlidersHorizontal className="w-8 h-8 text-primary" aria-hidden="true" />}
          />
        ) : (
          <div className="space-y-6 min-w-0 max-w-full">
            {/* Mode Switcher & File Bar */}
            <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex bg-bg p-1 rounded-xl border border-border gap-1" role="tablist" aria-label="Studio mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "filter"}
                    onClick={() => setMode("filter")}
                    className={`min-h-[44px] px-3 sm:px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      mode === "filter" ? "bg-primary text-primary-foreground" : "text-text-3 hover:text-text hover:bg-surface-elevated"
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                    <span>15 Filters</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "cvd"}
                    onClick={() => setMode("cvd")}
                    className={`min-h-[44px] px-3 sm:px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      mode === "cvd" ? "bg-primary text-primary-foreground" : "text-text-3 hover:text-text hover:bg-surface-elevated"
                    }`}
                  >
                    <Eye className="w-4 h-4" aria-hidden="true" />
                    <span>Color Blindness</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs text-text-3 truncate max-w-[180px]" title={file.name}>
                  {file.name}
                </span>
                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-border bg-bg text-text-3 hover:text-error hover:bg-error/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  aria-label="Remove image"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Controls Panel */}
            <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
              {mode === "filter" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2" role="group" aria-label="Image filter presets">
                    {FILTER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={activeFilter === preset.id}
                        onClick={() => handleSelectFilter(preset)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                          activeFilter === preset.id
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-bg text-text-2 border-border hover:bg-surface-elevated hover:text-text"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {currentPreset.hasSlider && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="filter-intensity" className="font-semibold text-text-2">
                          {currentPreset.sliderLabel}
                        </label>
                        <span className="font-mono text-text-3 tabular-nums">
                          {Math.round(intensity * 100)}%
                        </span>
                      </div>
                      <input
                        id="filter-intensity"
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={intensity}
                        onChange={(e) => setIntensity(parseFloat(e.target.value))}
                        className="w-full accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label="Color-vision deficiency modes">
                  {CVD_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={activeCvd === m.id}
                      onClick={() => setActiveCvd(m.id)}
                      className={`min-h-[44px] p-3 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        activeCvd === m.id
                          ? "bg-primary/10 border-primary text-text"
                          : "bg-bg border-border text-text-2 hover:bg-surface-elevated"
                      }`}
                    >
                      <div className="text-sm font-semibold">{m.label}</div>
                      <div className="text-xs text-text-3">{m.desc}</div>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={runProcessing}
                  disabled={processing}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-2 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />}
                  <span>{processing ? (progressMsg || "Processing...") : mode === "filter" ? `Apply ${currentPreset.label}` : `Simulate ${CVD_MODES.find((x) => x.id === activeCvd)?.label}`}</span>
                </button>

                {processing && (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-error/10 text-error border border-error/20 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Cancel
                  </button>
                )}

                {resultUrl && !processing && (
                  <a
                    href={resultUrl}
                    download={downloadName}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-surface-elevated border border-border text-text text-sm font-semibold flex items-center gap-2 hover:bg-bg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download {resultExt.toUpperCase()}</span>
                  </a>
                )}
              </div>
            </div>

            {error && (
              <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
                {error}
              </div>
            )}

            {/* Preview + Compare */}
            <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-text">Preview</h2>
                {resultUrl && (
                  <div className="flex items-center gap-1 bg-bg p-1 rounded-xl border border-border" role="group" aria-label="Compare view">
                    <button
                      type="button"
                      aria-pressed={compareView === "original"}
                      onClick={() => setCompareView("original")}
                      className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        compareView === "original" ? "bg-surface-elevated text-text" : "text-text-3 hover:text-text"
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Original</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={compareView === "processed"}
                      onClick={() => setCompareView("processed")}
                      className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        compareView === "processed" ? "bg-primary text-primary-foreground" : "text-text-3 hover:text-text"
                      }`}
                    >
                      Result
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-bg border border-border rounded-xl p-2 flex items-center justify-center min-h-[220px] max-h-[520px] overflow-hidden">
                {activePreviewUrl && (
                  <img
                    src={activePreviewUrl}
                    alt={compareView === "original" || !resultUrl ? "Original uploaded image" : "Filtered image result"}
                    className="max-w-full max-h-[480px] object-contain rounded-lg"
                  />
                )}
              </div>
            </div>

            {/* Luminance Histogram */}
            {histogram && histogram.length > 0 && (
              <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-text">
                  <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
                  <h2>Luminance Histogram (256 bins)</h2>
                </div>
                <div className="overflow-x-auto">
                  <svg
                    viewBox="0 0 256 64"
                    className="w-full h-24 bg-bg border border-border rounded-xl p-1"
                    role="img"
                    aria-label="256-bin luminance histogram of the processed image"
                  >
                    {histogram.map((count, idx) => {
                      const barH = (count / histogramMax) * 60;
                      return (
                        <rect
                          key={idx}
                          x={idx}
                          y={62 - barH}
                          width={1}
                          height={barH}
                          className="fill-primary/80"
                        />
                      );
                    })}
                  </svg>
                </div>
                <div className="flex justify-between text-xs text-text-3 font-mono">
                  <span>0 (Shadows)</span>
                  <span>128 (Midtones)</span>
                  <span>255 (Highlights)</span>
                </div>
              </div>
            )}
          </div>
        )}
      </EngineLoader>
    </div>
  );
}
