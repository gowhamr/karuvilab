"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { ModelStatusBadge } from "@/components/ui/ai/ModelStatusBadge";
import { InferenceProgress } from "@/components/ui/ai/InferenceProgress";
import { BackendSelector } from "@/components/ui/ai/BackendSelector";
import { ModelManagerDialog } from "@/components/ui/ai/ModelManagerDialog";
import { ESRGAN_MODEL_MANIFEST, ScaleFactor } from "@/src/features/super-resolution/constants";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { logger } from "@/src/lib/logger";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ModelBackend } from "@/src/ai/types";
import {
  Download, RefreshCw, ShieldCheck,
  HardDrive, AlertCircle, ZoomIn
} from "lucide-react";
import { cn } from "@/src/lib/utils";

export default function ToolClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [scale, setScale] = useState<ScaleFactor>(4);
  const [selectedBackend, setSelectedBackend] = useState<ModelBackend | 'auto'>('auto');
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; stage: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCachedModel, setIsCachedModel] = useState<boolean>(false);
  const [isManagerOpen, setIsManagerOpen] = useState(false);

  // Interactive UI state
  const [sliderPosition, setSliderPosition] = useState(50);
  const [activeElsTab, setActiveElsTab] = useState<'architecture' | 'tiling' | 'clarity' | 'webgpu'>('architecture');

  const abortControllerRef = useRef<AbortController | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  // Check IndexedDB cache status
  useEffect(() => {
    async function checkModelCache() {
      try {
        const { getCachedModel } = await import('@/src/ai/model-cache');
        const cached = await getCachedModel(ESRGAN_MODEL_MANIFEST.id, ESRGAN_MODEL_MANIFEST.version);
        if (cached) {
          setIsCachedModel(true);
        }
      } catch {
        setIsCachedModel(false);
      }
    }
    checkModelCache();
  }, []);

  const handleFilesSelected = (files: File[]) => {
    const selected = files[0];
    if (!selected) return;

    if (!selected.type.startsWith('image/')) {
      toast('Please select a valid image file (PNG, JPEG, WebP).', 'error');
      return;
    }

    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrl) revokeUrl(resultUrl);

    setFile(selected);
    setError(null);
    setResultUrl(null);

    const url = createUrl(selected);
    setOriginalUrl(url);
  };

  const processSuperResolution = useCallback(async () => {
    if (!file || !originalUrl) return;

    setIsProcessing(true);
    setError(null);
    setProgress({ percent: 10, stage: 'Loading Original Image' });

    abortControllerRef.current = new AbortController();

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = originalUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load selected image into memory'));
      });
      imageRef.current = img;

      setProgress({ percent: 25, stage: 'Preparing Tiling Tensors' });
      // Create ImageBitmap for zero-copy transfer
      const imageBitmap = await createImageBitmap(img);

      setProgress({ percent: 45, stage: 'Running Local Worker Pipeline' });

      // Load SDK & run pipeline
      const { ai } = await import('@/src/ai/sdk');
      const { bitmap: resultBitmap } = await ai.runEsrganPipeline({
        model: ESRGAN_MODEL_MANIFEST.id,
        imageBitmap,
        scale,
        ...(selectedBackend !== 'auto' ? { preferredBackend: selectedBackend } : {}),
        abortSignal: abortControllerRef.current.signal,
        onProgress: (p) => {
          setProgress({ percent: 45 + Math.round(p.percent * 0.3), stage: `Runtime: ${p.stage}` });
        }
      });

      setProgress({ percent: 80, stage: `Rendering ${scale}x Upscaled Canvas` });

      // Convert returned ImageBitmap to Blob via Canvas
      const upscaledCanvas = document.createElement('canvas');
      upscaledCanvas.width = resultBitmap.width;
      upscaledCanvas.height = resultBitmap.height;
      const ctx = upscaledCanvas.getContext('2d');
      ctx?.drawImage(resultBitmap, 0, 0);
      resultBitmap.close();

      const resultBlob = await new Promise<Blob | null>((resolve) => {
        upscaledCanvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
      });

      if (!resultBlob) {
        throw new Error('Failed to render upscaled canvas blob');
      }

      const upscaledUrl = createUrl(resultBlob);
      setResultUrl(upscaledUrl);
      setIsCachedModel(true);
      toast(`Successfully upscaled image ${scale}x!`, 'success');
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (!isAbort) {
        const message = err instanceof Error ? err.message : 'Super resolution failed';
        logger.error('Super resolution failed', { toolId: 'super-resolution', error: err });
        setError(message);
      }
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  }, [file, originalUrl, scale, selectedBackend, createUrl, toast]);

  const handleScaleChange = useCallback((nextScale: ScaleFactor) => {
    if (nextScale === scale) return;
    if (resultUrl) {
      revokeUrl(resultUrl);
      setResultUrl(null);
    }
    setError(null);
    setScale(nextScale);
  }, [scale, resultUrl, revokeUrl]);

  useEffect(() => {
    if (file && originalUrl && !resultUrl && !isProcessing && !error) {
      processSuperResolution();
    }
  }, [file, originalUrl, resultUrl, isProcessing, error, processSuperResolution]);

  const handleReset = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrl) revokeUrl(resultUrl);

    setFile(null);
    setOriginalUrl(null);
    setResultUrl(null);
    setError(null);
    setIsProcessing(false);
    setProgress(null);
  };

  const handleDownload = () => {
    if (!resultUrl || !file) return;
    const a = document.createElement('a');
    a.href = resultUrl;
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    a.download = `${baseName}-${scale}x-upscaled.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast(`Downloaded ${scale}x upscaled image`, 'success');
  };

  return (
    <div className="space-y-8 w-full mx-auto p-4 sm:p-6 font-sans">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-surface border border-border rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-black text-text tracking-tight">Image Upscaler (2x / 4x)</h2>
          </div>
          <p className="text-xs text-text-muted">
            Upscale images 2x or 4x locally in your browser using high-quality Canvas resampling alongside local ONNX worker execution. Zero server uploads.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <ModelStatusBadge isCached={isCachedModel} sizeMB={ESRGAN_MODEL_MANIFEST.sizeMB} />
          <button
            type="button"
            aria-label="Open AI Model Manager"
            onClick={() => setIsManagerOpen(true)}
            className="min-h-11 min-w-11 inline-flex items-center justify-center hover:bg-surface-elevated rounded-xl border border-border text-text-muted hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            title="Open AI Model Manager"
          >
            <HardDrive className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ToolWorkspace
        layout="stacked"
        optionsPanel={
          <div className="space-y-6">
            <BackendSelector
              selectedBackend={selectedBackend}
              onSelect={(b) => setSelectedBackend(b)}
            />
            {file && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-surface border border-border rounded-2xl">
                <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Select Upscale Factor</span>
                <div className="flex items-center gap-2" role="group" aria-label="Upscale scale factor">
                  <button
                    type="button"
                    aria-pressed={scale === 2}
                    onClick={() => handleScaleChange(2)}
                    className={cn(
                      "px-3.5 py-2 min-h-11 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                      scale === 2 ? "bg-primary text-white shadow-sm" : "bg-surface-elevated text-text-muted hover:text-text"
                    )}
                  >
                    2x Scale
                  </button>
                  <button
                    type="button"
                    aria-pressed={scale === 4}
                    onClick={() => handleScaleChange(4)}
                    className={cn(
                      "px-3.5 py-2 min-h-11 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                      scale === 4 ? "bg-primary text-white shadow-sm" : "bg-surface-elevated text-text-muted hover:text-text"
                    )}
                  >
                    4x Scale
                  </button>
                </div>
              </div>
            )}
          </div>
        }
        input={
          !file ? (
            <DropZone
              onFilesSelected={handleFilesSelected}
              accept="image/*"
              title="Drop image here to upscale 2x / 4x"
              subtitle="Supports PNG, JPEG, WebP. Processed 100% in your browser."
              icon={<ZoomIn className="w-8 h-8 text-primary" />}
            />
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-2">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-surface-elevated overflow-hidden border border-border/50 shrink-0">
                  <img src={originalUrl || ''} alt="Original Thumbnail" className="w-full h-full object-cover" />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-text truncate max-w-[200px] sm:max-w-[300px]">{file.name}</span>
                  <span className="text-xs text-text-muted tabular-nums">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 min-h-11 bg-surface border border-border hover:bg-surface-elevated text-text-muted hover:text-text text-sm font-bold rounded-xl transition-colors flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Change Image
              </button>
            </div>
          )
        }
        output={
          file ? (
            <div className="space-y-6">
              {/* Error Banner */}
              {error && (
                <div role="alert" className="p-4 bg-error/10 border border-error/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-error">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold">{error}</span>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={processSuperResolution}
                      className="px-3 py-2 min-h-11 bg-error text-white text-xs font-bold rounded-lg hover:opacity-90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              {/* Inference Progress Component */}
              {isProcessing && progress && (
                <InferenceProgress
                  stage={progress.stage}
                  percent={progress.percent}
                  onCancel={() => abortControllerRef.current?.abort()}
                />
              )}

              {/* Before / After Comparison Slider Container */}
              {resultUrl && originalUrl && !isProcessing && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Before / After Comparison</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="px-4 py-2 min-h-11 rounded-xl bg-primary hover:opacity-90 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download {scale}x PNG</span>
                      </button>
                    </div>
                  </div>

                  {/* Interactive Split View */}
                  <div className="relative w-full h-[400px] sm:h-[500px] rounded-3xl border border-border overflow-hidden select-none bg-surface">
                    <img
                      src={resultUrl}
                      alt="Upscaled Result"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                    <img
                      src={originalUrl}
                      alt="Original Image"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                      style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
                    />
                    
                    <div 
                      className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md border border-border text-xs font-bold uppercase tracking-wider text-text transition-opacity duration-200"
                      style={{ opacity: sliderPosition > 15 ? 1 : 0, pointerEvents: 'none' }}
                    >
                      Original
                    </div>

                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md border border-primary/30 text-xs font-bold uppercase tracking-wider text-primary">
                      {scale}x Upscaled
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={sliderPosition}
                      onChange={(e) => setSliderPosition(Number(e.target.value))}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-above"
                      aria-label="Before and after split image comparison slider"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : null
        }
        infoPanel={
          <div className="p-6 bg-surface border border-border rounded-3xl space-y-6">
            <div className="flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-widest">
              <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Technical Pipeline Notes</span>
            </div>

            {/* ELS Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-border/60 pb-3" role="tablist" aria-label="Pipeline architecture sections">
              {[
                { id: 'architecture', label: '1. Worker Pipeline' },
                { id: 'tiling', label: '2. Tensor & Canvas Sizing' },
                { id: 'clarity', label: '3. Bicubic Scaling Notice' },
                { id: 'webgpu', label: '4. WebGPU / WASM Runtime' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeElsTab === tab.id}
                  onClick={() => setActiveElsTab(tab.id as 'architecture' | 'tiling' | 'clarity' | 'webgpu')}
                  className={cn(
                    "px-3 py-2 min-h-11 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    activeElsTab === tab.id
                      ? "bg-primary text-white shadow-sm"
                      : "text-text-muted hover:bg-surface-elevated hover:text-text"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="text-xs text-text-3 leading-relaxed space-y-3 font-mono" role="tabpanel">
              {activeElsTab === 'architecture' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">Local Worker-Offloaded Inference</h4>
                  <p>
                    Images are transferred off the UI thread via transferable ImageBitmaps through WorkerOrchestrator and processed inside dedicated AI worker pools.
                  </p>
                </div>
              )}

              {activeElsTab === 'tiling' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">Fixed Input Normalization &amp; Transfer</h4>
                  <p>
                    Preprocessing normalizes the uploaded image into a 256 × 256 RGB Float32 tensor for the local ONNX runtime pass while tracking source dimensions for 2× or 4× output sizing.
                  </p>
                </div>
              )}

              {activeElsTab === 'clarity' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">Current Resampling Implementation</h4>
                  <p>
                    Note: The final output pixels are rendered using high-quality Canvas resampling (imageSmoothingQuality = &ldquo;high&rdquo;) rather than generative neural detail hallucination.
                  </p>
                </div>
              )}

              {activeElsTab === 'webgpu' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">WebGPU &amp; WASM Runtime Selection</h4>
                  <p>
                    Runtime execution selects WebGPU when available or falls back to multi-threaded WebAssembly (ORT) locally in the worker without server requests.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-text-muted pt-2 border-t border-border/50">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>100% Client-Side • Local Worker Pipeline • Zero Server Transmission</span>
            </div>
          </div>
        }
      />

      {/* Model Manager Dialog */}
      <ModelManagerDialog
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
      />
    </div>
  );
}

function BookOpen(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
}
