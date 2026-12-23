"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { ModelStatusBadge } from "@/components/ui/ai/ModelStatusBadge";
import { InferenceProgress } from "@/components/ui/ai/InferenceProgress";
import { BackendSelector } from "@/components/ui/ai/BackendSelector";
import { ModelManagerDialog } from "@/components/ui/ai/ModelManagerDialog";
import { runDocumentAiPipeline, DocumentPipelineResult } from "@/src/features/document-ai/pipeline";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useToast } from "@/components/ui/Toast";
import { ModelBackend } from "@/src/ai/types";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import {
  FileText,
  Download,
  RefreshCw,
  ShieldCheck,
  HardDrive,
  AlertCircle,
  BookOpen,
} from "lucide-react";
import { cn } from "@/src/lib/utils";

type ElsTab = "enhancement" | "ocr" | "layout" | "searchable";

export default function ToolClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);

  const [contrast, setContrast] = useState(true);
  const [selectedBackend, setSelectedBackend] = useState<ModelBackend | "auto">("auto");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; stage: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCachedModel, setIsCachedModel] = useState<boolean>(false);
  const [isManagerOpen, setIsManagerOpen] = useState(false);

  // Interactive UI state
  const [sliderPosition, setSliderPosition] = useState(50);
  const [activeElsTab, setActiveElsTab] = useState<ElsTab>("enhancement");

  const abortControllerRef = useRef<AbortController | null>(null);

  const handleFilesSelected = (files: File[]) => {
    const selected = files[0];
    if (!selected) return;

    if (!selected.type.startsWith("image/")) {
      toast("Please upload a scanned document image (PNG, JPEG, or WebP). For multi-page PDFs, use Document & Book Scanner.", "error");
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

  const processDocumentAi = useCallback(async () => {
    if (!file || !originalUrl) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setProgress({ percent: 25, stage: "Rendering Document Image" });

    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = originalUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to render document image"));
      });

      if (controller.signal.aborted) {
        throw new DOMException("Operation aborted", "AbortError");
      }

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0);

      setProgress({ percent: 60, stage: "Applying Contrast Cleanup" });

      const pipelineResult: DocumentPipelineResult = await runDocumentAiPipeline(
        canvas,
        { contrast },
        controller.signal
      );

      setProgress({ percent: 85, stage: "Encoding Enhanced PNG" });

      const resultBlob = await new Promise<Blob | null>((resolve) => {
        pipelineResult.cleanedCanvas.toBlob((blob) => resolve(blob), "image/png", 0.95);
      });

      if (controller.signal.aborted) {
        throw new DOMException("Operation aborted", "AbortError");
      }

      if (!resultBlob) throw new Error("Failed to generate enhanced document image");

      const cleanedUrl = createUrl(resultBlob);
      setResultUrl((prev) => {
        if (prev) revokeUrl(prev);
        return cleanedUrl;
      });
      setIsCachedModel(true);
      toast("Document image enhanced locally!", "success");
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      if (!isAbort) {
        const message = err instanceof Error ? err.message : "Document cleanup failed";
        setError(message);
      }
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  }, [file, originalUrl, contrast, createUrl, revokeUrl, toast]);

  useEffect(() => {
    if (file && originalUrl && !resultUrl && !isProcessing && !error) {
      processDocumentAi();
    }
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [file, originalUrl, resultUrl, isProcessing, error, processDocumentAi]);

  const handleReset = () => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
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
    const a = document.createElement("a");
    a.href = resultUrl;
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    a.download = `${baseName}-ai-enhanced.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast("Downloaded enhanced document PNG", "success");
  };

  // ── Input slot ──────────────────────────────────────────────────────────────
  const inputSlot = !file ? (
    <DropZone
      onFilesSelected={handleFilesSelected}
      accept="image/png,image/jpeg,image/webp,image/*"
      title="Drop a scanned document image here to enhance"
      subtitle="Supports PNG, JPEG, and WebP images. 100% offline-first processing."
      icon={<FileText className="w-8 h-8 text-blue" aria-hidden="true" />}
    />
  ) : (
    <div className="space-y-4">
      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-4 bg-error/10 border border-error/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-error"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={processDocumentAi}
              className="min-h-11 px-3 py-2 bg-error text-white text-xs font-bold rounded-lg hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="min-h-11 px-3 py-2 bg-surface border border-border text-text-muted text-xs font-bold rounded-lg hover:bg-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Inference Progress */}
      {isProcessing && progress && (
        <InferenceProgress
          stage={progress.stage}
          percent={progress.percent}
          onCancel={() => abortControllerRef.current?.abort()}
        />
      )}

      {/* File accepted status */}
      {!error && !isProcessing && !resultUrl && (
        <p className="text-xs text-text-muted text-center py-4">
          {file.name} — ready to process.
        </p>
      )}
    </div>
  );

  // ── Options slot ────────────────────────────────────────────────────────────
  const optionsSlot = (
    <div className="space-y-4">
      {/* Model header row */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Processing Engine</span>
        <div className="flex items-center gap-2">
          <ModelStatusBadge isCached={isCachedModel} sizeMB={8.2} />
          <button
            type="button"
            onClick={() => setIsManagerOpen(true)}
            className="min-w-11 min-h-11 flex items-center justify-center hover:bg-elevated rounded-xl border border-border text-text-muted hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            title="Open AI Model Manager"
            aria-label="Open AI Model Manager"
          >
            <HardDrive className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Backend selector */}
      <BackendSelector
        selectedBackend={selectedBackend}
        onSelect={(b) => setSelectedBackend(b)}
      />

      {/* Enhancement toggles */}
      <div className="space-y-2 pt-2 border-t border-border">
        <span className="block text-xs font-bold text-text-muted uppercase tracking-wider">
          Enhancement Options
        </span>
        <div className="grid grid-cols-1 gap-2">
          <label className="min-h-11 flex items-center gap-2.5 cursor-pointer text-xs font-bold text-text-2">
            <input
              type="checkbox"
              checked={contrast}
              onChange={(e) => {
                setContrast(e.target.checked);
                if (file && originalUrl) {
                  setResultUrl(null);
                }
              }}
              className="w-4 h-4 rounded text-blue accent-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            <span>Text Contrast Boost</span>
          </label>
          <p className="text-xs text-text-muted leading-relaxed">
            Currently applies local luminance contrast thresholding and exports PNG. For multi-page camera scanning, perspective deskew, and PDF export, use Document &amp; Book Scanner.
          </p>
        </div>
      </div>
    </div>
  );

  // ── Output slot ─────────────────────────────────────────────────────────────
  const outputSlot =
    resultUrl && originalUrl && !isProcessing ? (
      <div className="space-y-4" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-text-muted uppercase tracking-wider">
              Before / After Preview
            </span>
            <span className="text-xs font-semibold text-text-3 tabular-nums">
              ({sliderPosition}%)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-11 px-3 py-2 rounded-xl border border-border hover:bg-elevated text-xs font-semibold text-text-muted hover:text-text transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-11 px-4 py-2 rounded-xl bg-blue hover:bg-blue-dark text-white text-xs font-bold transition-colors shadow-md flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download Enhanced PNG</span>
            </button>
          </div>
        </div>

        {/* Split Comparison Slider */}
        <div className="relative w-full h-[400px] sm:h-[500px] rounded-3xl border border-border overflow-hidden select-none bg-surface">
          <img
            src={resultUrl}
            alt="Enhanced Document Result"
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          />

          <div
            className="absolute inset-0 overflow-hidden pointer-events-none"
            style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
          >
            <img
              src={originalUrl}
              alt="Original Document Page"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md border border-border text-xs font-bold uppercase tracking-wider text-text">
              Original
            </div>
          </div>

          <div
            className="absolute inset-y-0 w-0.5 bg-blue shadow-2xl pointer-events-none"
            style={{ left: `${sliderPosition}%` }}
            aria-hidden="true"
          />

          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-md border border-blue/30 text-xs font-bold uppercase tracking-wider text-blue pointer-events-none">
            Enhanced
          </div>

          <input
            type="range"
            min="0"
            max="100"
            value={sliderPosition}
            onChange={(e) => setSliderPosition(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-above focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            aria-label="Before and after split comparison slider"
          />
        </div>
      </div>
    ) : null;

  // ── Info / ELS slot ──────────────────────────────────────────────────────────
  const infoPanelSlot = (
    <div className="p-6 bg-surface border border-border rounded-3xl space-y-6">
      <div className="flex items-center gap-2 text-xs font-bold text-text-4 uppercase tracking-widest">
        <BookOpen className="w-4 h-4 text-blue" aria-hidden="true" />
        <span>Educational Learning Section (ELS)</span>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border/60 pb-3" role="tablist" aria-label="Document enhancement concepts">
        {(
          [
            { id: "enhancement", label: "1. Contrast & Thresholding" },
            { id: "ocr", label: "2. Neural OCR Concepts" },
            { id: "layout", label: "3. Layout Structural Parsing" },
            { id: "searchable", label: "4. Searchable Text Layers" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeElsTab === tab.id}
            onClick={() => setActiveElsTab(tab.id)}
            className={cn(
              "min-h-11 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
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
        {activeElsTab === "enhancement" && (
          <div className="space-y-2">
            <h4 className="font-bold text-text text-sm">Adaptive Binarization &amp; Noise Filtering</h4>
            <p>
              Scanned documents often contain shadows, punch holes, and paper yellowing.
              Luminance thresholding separates dark ink strokes from noisy backgrounds to boost contrast.
            </p>
          </div>
        )}

        {activeElsTab === "ocr" && (
          <div className="space-y-2">
            <h4 className="font-bold text-text text-sm">CRNN Character Recognition</h4>
            <p>
              In full OCR pipelines, text line images pass through a Convolutional Recurrent Neural Network (CRNN) to extract sequence features decoded via Connectionist Temporal Classification (CTC).
            </p>
          </div>
        )}

        {activeElsTab === "layout" && (
          <div className="space-y-2">
            <h4 className="font-bold text-text text-sm">Layout &amp; Block Analysis</h4>
            <p>
              Spatial bounding boxes can be categorized into structural document elements (headings, paragraphs, tables, images) for downstream semantic indexing.
            </p>
          </div>
        )}

        {activeElsTab === "searchable" && (
          <div className="space-y-2">
            <h4 className="font-bold text-text text-sm">Searchable Invisible PDF Text Layers</h4>
            <p>
              Extracted character bounding box coordinates are embedded as an invisible PDF text layer over the cleaned background image, enabling text selection and searching.
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs font-mono text-text-4 pt-2 border-t border-border/50">
        <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
        <span>100% Client-Side • Browser Canvas Processing • Zero Server Transmission</span>
      </div>
    </div>
  );

  return (
    <>
      <ToolWorkspace
        layout="split"
        input={inputSlot}
        optionsPanel={optionsSlot}
        output={outputSlot}
        infoPanel={infoPanelSlot}
      />

      {/* Model Manager Dialog */}
      <ModelManagerDialog
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
      />
    </>
  );
}
