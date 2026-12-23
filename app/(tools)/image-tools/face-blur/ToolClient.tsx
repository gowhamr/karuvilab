"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { ModelStatusBadge } from "@/components/ui/ai/ModelStatusBadge";
import { InferenceProgress } from "@/components/ui/ai/InferenceProgress";
import { BackendSelector } from "@/components/ui/ai/BackendSelector";
import { ModelManagerDialog } from "@/components/ui/ai/ModelManagerDialog";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { YOLO_FACE_MANIFEST, BlurStyle } from "@/src/features/detection/constants";
import { DetectedObjectBox } from "@/src/features/detection/postprocess";
import { renderBlurredCanvas } from "@/src/features/detection/renderer";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { logger } from "@/src/lib/logger";
import { useToast } from "@/components/ui/Toast";
import { ModelBackend } from "@/src/ai/types";
import {
  Download, RefreshCw, ShieldCheck,
  HardDrive, AlertCircle, EyeOff, BookOpen
} from "lucide-react";
import { cn } from "@/src/lib/utils";

export default function ToolClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [blurStyle, setBlurStyle] = useState<BlurStyle>('pixelate');
  const [blurStrength, setBlurStrength] = useState<number>(20);
  const [selectedBackend, setSelectedBackend] = useState<ModelBackend | 'auto'>('auto');
  
  const [detectedBoxes, setDetectedBoxes] = useState<DetectedObjectBox[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; stage: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCachedModel, setIsCachedModel] = useState<boolean>(false);
  const [isManagerOpen, setIsManagerOpen] = useState(false);

  // Interactive UI state
  const [sliderPosition, setSliderPosition] = useState(50);
  const [activeElsTab, setActiveElsTab] = useState<'yolo' | 'nms' | 'rendering' | 'privacy'>('yolo');

  const abortControllerRef = useRef<AbortController | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const lastRenderedRef = useRef<{ style: BlurStyle; strength: number } | null>(null);

  // Check IndexedDB cache status
  useEffect(() => {
    async function checkModelCache() {
      try {
        const { getCachedModel } = await import('@/src/ai/model-cache');
        const cached = await getCachedModel(YOLO_FACE_MANIFEST.id, YOLO_FACE_MANIFEST.version);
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
    setDetectedBoxes([]);

    const url = createUrl(selected);
    setOriginalUrl(url);
  };

  const processFaceBlur = useCallback(async () => {
    if (!file || !originalUrl) return;

    setIsProcessing(true);
    setError(null);
    setProgress({ percent: 15, stage: 'Loading Photo into Memory' });

    abortControllerRef.current = new AbortController();

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = originalUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load selected photo into memory'));
      });
      imageRef.current = img;

      setProgress({ percent: 30, stage: 'Preparing Image for Detection' });

      // Create ImageBitmap for zero-copy transfer
      const imageBitmap = await createImageBitmap(img);

      setProgress({ percent: 50, stage: 'Running YOLOv8 Face Detection' });

      // Load model via KaruviLab AI SDK
      const { ai } = await import('@/src/ai/sdk');
      const boxes = await ai.runYoloPipeline({
        model: YOLO_FACE_MANIFEST.id,
        imageBitmap,
        confidenceThreshold: 0.45,
        ...(selectedBackend !== 'auto' ? { preferredBackend: selectedBackend } : {}),
        abortSignal: abortControllerRef.current.signal,
        onProgress: (p) => {
          setProgress({ percent: 50 + Math.round(p.percent * 0.3), stage: `Detection Engine: ${p.stage}` });
        }
      });

      setDetectedBoxes(boxes);

      setProgress({ percent: 85, stage: `Applying ${blurStyle} Privacy Mask` });

      // Render privacy blur
      const blurredCanvas = await renderBlurredCanvas({
        image: img,
        boxes,
        style: blurStyle,
        blurStrength
      });

      const outputMime = file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png';
      const resultBlob = await new Promise<Blob | null>((resolve) => {
        blurredCanvas.toBlob((blob) => resolve(blob), outputMime, 0.95);
      });

      if (!resultBlob) {
        throw new Error('Failed to render blurred image blob');
      }

      const blurredUrl = createUrl(resultBlob);
      lastRenderedRef.current = { style: blurStyle, strength: blurStrength };
      setResultUrl(blurredUrl);
      setIsCachedModel(true);
      toast(`Found and blurred ${boxes.length} face(s)!`, 'success');
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (!isAbort) {
        const message = err instanceof Error ? err.message : 'Face blur failed';
        setError(message);
      }
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  }, [file, originalUrl, blurStyle, blurStrength, selectedBackend, createUrl, toast]);

  useEffect(() => {
    if (file && originalUrl && !resultUrl && !isProcessing && !error) {
      processFaceBlur();
    }
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [file, originalUrl, resultUrl, isProcessing, error, processFaceBlur]);

  const reRenderFaceBlur = useCallback(async (style: BlurStyle, strength: number) => {
    if (!imageRef.current || detectedBoxes.length === 0 || !file) return;
    try {
      const blurredCanvas = await renderBlurredCanvas({
        image: imageRef.current,
        boxes: detectedBoxes,
        style,
        blurStrength: strength
      });

      const outputMime = file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png';
      const resultBlob = await new Promise<Blob | null>((resolve) => {
        blurredCanvas.toBlob((blob) => resolve(blob), outputMime, 0.95);
      });

      if (resultBlob) {
        lastRenderedRef.current = { style, strength };
        setResultUrl((prev) => {
          if (prev) revokeUrl(prev);
          return createUrl(resultBlob);
        });
      }
    } catch (err) {
      logger.error('Re-render failed', { toolId: 'face-blur', action: 'reRenderFaceBlur', error: err });
    }
  }, [detectedBoxes, file, createUrl, revokeUrl]);

  useEffect(() => {
    if (!resultUrl || detectedBoxes.length === 0 || isProcessing) return;
    if (
      lastRenderedRef.current &&
      lastRenderedRef.current.style === blurStyle &&
      lastRenderedRef.current.strength === blurStrength
    ) {
      return;
    }
    const timer = setTimeout(() => {
      reRenderFaceBlur(blurStyle, blurStrength);
    }, 80);
    return () => clearTimeout(timer);
  }, [blurStyle, blurStrength, resultUrl, detectedBoxes.length, isProcessing, reRenderFaceBlur]);

  const handleReset = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (originalUrl) revokeUrl(originalUrl);
    if (resultUrl) revokeUrl(resultUrl);

    lastRenderedRef.current = null;
    imageRef.current = null;
    setFile(null);
    setOriginalUrl(null);
    setResultUrl(null);
    setError(null);
    setIsProcessing(false);
    setProgress(null);
    setDetectedBoxes([]);
  };

  const handleDownload = () => {
    if (!resultUrl || !file) return;
    const a = document.createElement('a');
    a.href = resultUrl;
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/webp' ? 'webp' : 'png';
    a.download = `${baseName}-privacy-blurred.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('Downloaded anonymized photo', 'success');
  };

  return (
    <>
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-surface border border-border rounded-3xl mb-8">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue/10 border border-blue/20 flex items-center justify-center text-blue">
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-black text-text tracking-tight">AI Face Blur &amp; Privacy Shield</h1>
          </div>
          <p className="text-xs text-text-muted">
            Automatically detect and blur faces in photos using local AI (YOLOv8). 100% private, zero uploads.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <ModelStatusBadge isCached={isCachedModel} sizeMB={YOLO_FACE_MANIFEST.sizeMB} />
          <button
            type="button"
            onClick={() => setIsManagerOpen(true)}
            aria-label="Open AI Model Manager"
            className="min-w-11 min-h-11 inline-flex items-center justify-center hover:bg-elevated rounded-xl border border-border text-text-muted hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-text-muted uppercase tracking-wider">Blur Mask Style</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBlurStyle('pixelate')}
                      aria-pressed={blurStyle === 'pixelate'}
                      className={cn(
                        "flex-1 min-h-11 px-3 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                        blurStyle === 'pixelate' ? "bg-blue text-white shadow-sm" : "bg-elevated text-text-muted hover:text-text"
                      )}
                    >
                      Pixelated
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlurStyle('gaussian')}
                      aria-pressed={blurStyle === 'gaussian'}
                      className={cn(
                        "flex-1 min-h-11 px-3 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                        blurStyle === 'gaussian' ? "bg-blue text-white shadow-sm" : "bg-elevated text-text-muted hover:text-text"
                      )}
                    >
                      Gaussian Blur
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-text-muted uppercase tracking-wider">
                    <label htmlFor="blur-strength-slider">Blur Radius / Intensity</label>
                    <span className="text-blue font-mono tabular-nums">{blurStrength}px</span>
                  </div>
                  <input
                    id="blur-strength-slider"
                    type="range"
                    min="5"
                    max="50"
                    value={blurStrength}
                    onChange={(e) => setBlurStrength(Number(e.target.value))}
                    className="w-full min-h-11 cursor-pointer accent-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg"
                  />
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
              title="Drop photo here to blur faces automatically"
              subtitle="Supports PNG, JPEG, WebP. Anonymized 100% in your browser."
              icon={<EyeOff className="w-8 h-8 text-blue" />}
            />
          ) : null
        }
        output={
          file ? (
            <div className="space-y-6">
              {error && (
                <div role="alert" className="p-4 bg-error/10 border border-error/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-error">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold">{error}</span>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={processFaceBlur}
                      className="min-h-11 px-4 py-2 bg-error text-white text-xs font-bold rounded-lg hover:bg-error/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-11 px-4 py-2 bg-surface border border-border text-text-muted text-xs font-bold rounded-lg hover:bg-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}

              {isProcessing && progress && (
                <InferenceProgress
                  stage={progress.stage}
                  percent={progress.percent}
                  onCancel={() => abortControllerRef.current?.abort()}
                />
              )}

              {resultUrl && originalUrl && !isProcessing && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2" aria-live="polite">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Before / After Comparison</span>
                      <span className="px-2 py-0.5 rounded-md bg-success/10 text-success text-xs font-mono font-bold border border-success/20 tabular-nums">
                        {detectedBoxes.length} Face(s) Protected
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleReset}
                        className="min-h-11 px-3 rounded-xl border border-border hover:bg-elevated text-xs font-semibold text-text-muted hover:text-text transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="min-h-11 px-4 rounded-xl bg-blue hover:bg-blue-dark text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download Anonymized Photo</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative w-full h-[400px] sm:h-[500px] rounded-3xl border border-border overflow-hidden select-none bg-surface">
                    <img
                      src={resultUrl}
                      alt="Anonymized Photo Result"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />

                    <img
                      src={originalUrl}
                      alt="Original Photo"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                      style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
                    />
                    
                    <div 
                      className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md border border-border text-tiny font-bold uppercase tracking-wider text-text transition-opacity duration-200"
                      style={{ opacity: sliderPosition > 15 ? 1 : 0, pointerEvents: 'none' }}
                    >
                      Original
                    </div>

                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md border border-blue/30 text-tiny font-bold uppercase tracking-wider text-blue">
                      Privacy Shield Active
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
            <div className="flex items-center gap-2 text-xs font-bold text-text-4 uppercase tracking-widest">
              <BookOpen className="w-4 h-4 text-blue" aria-hidden="true" />
              <span>Educational Learning Section (ELS)</span>
            </div>

            <div role="tablist" aria-label="Face detection learning topics" className="flex flex-wrap gap-2 border-b border-border/60 pb-3">
              {[
                { id: 'yolo' as const, label: '1. YOLOv8 Face Architecture' },
                { id: 'nms' as const, label: '2. Non-Maximum Suppression' },
                { id: 'rendering' as const, label: '3. Pixelated & Gaussian Blur' },
                { id: 'privacy' as const, label: '4. Zero-Data Privacy' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeElsTab === tab.id}
                  onClick={() => setActiveElsTab(tab.id)}
                  className={cn(
                    "min-h-11 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    activeElsTab === tab.id
                      ? "bg-blue text-white shadow-sm"
                      : "text-text-muted hover:bg-elevated hover:text-text"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="text-xs text-text-3 leading-relaxed space-y-3 font-mono">
              {activeElsTab === 'yolo' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">YOLOv8 Single-Shot Detection Architecture</h4>
                  <p>
                    YOLO (You Only Look Once) treats object detection as a single regression problem, directly predicting bounding box coordinates and class confidence scores from full image pixels in one forward pass.
                  </p>
                </div>
              )}

              {activeElsTab === 'nms' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">Non-Maximum Suppression (NMS)</h4>
                  <p>
                    Object detectors generate thousands of overlapping candidate bounding boxes.
                    NMS filters redundant boxes by comparing Intersection over Union (IoU) metrics, keeping only the highest-confidence detection per face.
                  </p>
                </div>
              )}

              {activeElsTab === 'rendering' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">Canvas Clipping &amp; Blur Rendering</h4>
                  <p>
                    The privacy mask uses 2D canvas context clipping (<code>ctx.clip()</code>) to isolate detected face bounding boxes before applying spatial pixelation or 2D Gaussian kernel convolution.
                  </p>
                </div>
              )}

              {activeElsTab === 'privacy' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-text text-sm">Client-Side Zero Transmission Guarantee</h4>
                  <p>
                    Sensitive faces and PII data are processed entirely inside your local browser instance via Web Workers.
                    No images or detected face coordinates are ever transmitted to external cloud servers.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-text-4 pt-2 border-t border-border/50">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>100% Client-Side • ONNX Runtime Web • Zero Server Transmission</span>
            </div>
          </div>
        }
      />

      {/* Model Manager Dialog */}
      <ModelManagerDialog
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
      />
    </>
  );
}
