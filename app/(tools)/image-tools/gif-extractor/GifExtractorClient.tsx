"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { m, AnimatePresence } from "framer-motion";
import { useFocusTrap } from "@/src/lib/a11y/useFocusTrap";
import {
  Film,
  Download,
  FileArchive,
  RefreshCw,
  ZoomIn,
  Copy,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
  Info,
  CheckSquare,
  Square,
  Eye,
  EyeOff,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { useObjectUrlManager, useAsyncSafeState } from "@/src/lib/hooks";
import { formatError } from "@/src/lib/formatError";
import { extractGifFrames } from "@/src/format-utils";
import { blobManager } from "@/src/lib/blob-manager";
import { useToast } from "@/components/ui/Toast";

interface FrameItem {
  id: number; // 1-indexed
  blob: Blob;
  url: string;
  sizeFormatted: string;
  sizeBytes: number;
  width: number;
  height: number;
}

const CHECKERBOARD_BG = {
  backgroundImage: `linear-gradient(45deg, #cbd5e1 25%, transparent 25%), 
                    linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), 
                    linear-gradient(45deg, transparent 75%, #cbd5e1 75%), 
                    linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)`,
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
};

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = blobManager.create(blob);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      blobManager.revoke(url);
    };
    img.onerror = () => {
      resolve({ width: 0, height: 0 });
      blobManager.revoke(url);
    };
    img.src = url;
  });
}

export default function GifExtractorClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  const [file, setFile] = useAsyncSafeState<File | null>(null);
  const [gifUrl, setGifUrl] = useAsyncSafeState<string | null>(null);
  const [frames, setFrames] = useAsyncSafeState<FrameItem[]>([]);
  const [isExtracting, setIsExtracting] = useAsyncSafeState<boolean>(false);
  const [extractProgress, setExtractProgress] = useAsyncSafeState<string>("");
  const [error, setError] = useAsyncSafeState<string | null>(null);
  const [totalFrameCount, setTotalFrameCount] = useAsyncSafeState<number>(0);
  const [isCapped, setIsCapped] = useAsyncSafeState<boolean>(false);

  // Selection & Grid settings
  const [selectedIds, setSelectedIds] = useAsyncSafeState<Set<number>>(new Set());
  const [columnCount, setColumnCount] = useAsyncSafeState<number>(4);
  const [showOriginalPreview, setShowOriginalPreview] = useAsyncSafeState<boolean>(false);
  const [isZipping, setIsZipping] = useAsyncSafeState<boolean>(false);
  const [copiedFrameId, setCopiedFrameId] = useAsyncSafeState<number | null>(null);

  // Lightbox Modal state
  const [activeModalIndex, setActiveModalIndex] = useAsyncSafeState<number | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, activeModalIndex !== null && Boolean(frames[activeModalIndex]));

  const resetAll = useCallback(() => {
    if (gifUrl) revokeUrl(gifUrl);
    frames.forEach((f) => revokeUrl(f.url));
    setFile(null);
    setGifUrl(null);
    setFrames([]);
    setIsExtracting(false);
    setExtractProgress("");
    setError(null);
    setTotalFrameCount(0);
    setIsCapped(false);
    setSelectedIds(new Set());
    setActiveModalIndex(null);
  }, [gifUrl, frames, revokeUrl, setFile, setGifUrl, setFrames, setIsExtracting, setExtractProgress, setError, setTotalFrameCount, setIsCapped, setSelectedIds, setActiveModalIndex]);

  const processFile = useCallback(
    async (selectedFile: File) => {
      resetAll();
      setFile(selectedFile);
      const mainUrl = createUrl(selectedFile);
      setGifUrl(mainUrl);
      setIsExtracting(true);
      setError(null);
      setExtractProgress("Decoding GIF animation frames...");

      try {
        const rawBlobs = await extractGifFrames(selectedFile);

        if (!rawBlobs || rawBlobs.length === 0) {
          throw new Error("No frames could be extracted from this image. Ensure it is a valid animated GIF.");
        }

        const totalCount = rawBlobs.length;
        setTotalFrameCount(totalCount);

        // Cap at 100 frames for memory safety
        const safeBlobs = rawBlobs.slice(0, 100);
        if (totalCount > 100) {
          setIsCapped(true);
        }

        setExtractProgress("Processing extracted frames...");

        const frameItems: FrameItem[] = [];
        for (let i = 0; i < safeBlobs.length; i++) {
          const blob = safeBlobs[i]!;
          const frameUrl = createUrl(blob);
          const { width, height } = await getImageDimensions(blob);

          frameItems.push({
            id: i + 1,
            blob,
            url: frameUrl,
            sizeFormatted: formatBytes(blob.size),
            sizeBytes: blob.size,
            width,
            height,
          });
        }

        setFrames(frameItems);
        // Select all by default
        setSelectedIds(new Set(frameItems.map((f) => f.id)));
      } catch (err: unknown) {
        setError(formatError(err));
      } finally {
        setIsExtracting(false);
        setExtractProgress("");
      }
    },
    [resetAll, setFile, createUrl, setGifUrl, setIsExtracting, setError, setExtractProgress, setTotalFrameCount, setIsCapped, setFrames, setSelectedIds]
  );

  const handleFilesSelected = (files: FileList | File[]) => {
    const selectedFile = files instanceof FileList ? files[0] : files[0];
    if (selectedFile) {
      processFile(selectedFile);
    }
  };

  // Toggle single frame selection
  const toggleSelectFrame = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  // Toggle select all
  const toggleSelectAll = () => {
    if (selectedIds.size === frames.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(frames.map((f) => f.id)));
    }
  };

  // Download single frame
  const downloadSingleFrame = (frame: FrameItem) => {
    const baseName = file?.name.replace(/\.[^.]+$/, "") || "gif";
    const fileName = `${baseName}_frame_${String(frame.id).padStart(3, "0")}.png`;
    const a = document.createElement("a");
    a.href = frame.url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Copy single frame to clipboard
  const copyFrameToClipboard = async (frame: FrameItem) => {
    try {
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
        throw new Error("Copying images is not supported in this browser context.");
      }
      await navigator.clipboard.write([
        new ClipboardItem({
          [frame.blob.type || "image/png"]: frame.blob,
        }),
      ]);
      setCopiedFrameId(frame.id);
      toast(`Frame #${frame.id} copied to clipboard`, "success");
      setTimeout(() => setCopiedFrameId(null), 2000);
    } catch (err) {
      toast(formatError(err), "error");
    }
  };

  // Download ZIP
  const handleDownloadZip = async (targetFrames?: FrameItem[]) => {
    const framesToZip = targetFrames || frames.filter((f) => selectedIds.has(f.id));
    if (framesToZip.length === 0) return;

    setIsZipping(true);
    try {
      const baseName = file?.name.replace(/\.[^.]+$/, "") || "gif";
      const filesData: Record<string, Uint8Array> = {};

      for (const frame of framesToZip) {
        const arrayBuffer = await frame.blob.arrayBuffer();
        const fileName = `${baseName}_frame_${String(frame.id).padStart(3, "0")}.png`;
        filesData[fileName] = new Uint8Array(arrayBuffer);
      }
      
      const { workerManager } = await import("@/src/workers/manager");
      const zipped = await workerManager.runZip(filesData);
      const zipBlob = new Blob([zipped as unknown as BlobPart], { type: "application/zip" });
      const downloadUrl = blobManager.create(zipBlob);

      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `${baseName}_extracted_frames.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      blobManager.revoke(downloadUrl);
    } catch (err) {
      setError("Failed to create ZIP archive: " + formatError(err));
    } finally {
      setIsZipping(false);
    }
  };

  // Keyboard navigation for Lightbox modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeModalIndex === null) return;

      if (e.key === "Escape") {
        setActiveModalIndex(null);
      } else if (e.key === "ArrowLeft") {
        setActiveModalIndex(activeModalIndex !== null && activeModalIndex > 0 ? activeModalIndex - 1 : frames.length - 1);
      } else if (e.key === "ArrowRight") {
        setActiveModalIndex(activeModalIndex !== null && activeModalIndex < frames.length - 1 ? activeModalIndex + 1 : 0);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeModalIndex, frames.length, setActiveModalIndex]);

  const activeModalFrame = activeModalIndex !== null ? frames[activeModalIndex] : null;

  const inputContent = (
    <div className="space-y-6">
      {!file && !isExtracting ? (
        <DropZone
          onFilesSelected={handleFilesSelected}
          accept="image/gif,.gif"
          multiple={false}
          title="Drop GIF image here"
          description="Supports animated .gif files. Processed 100% locally."
          icon={<Film className="w-8 h-8" />}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="min-w-0 pr-4">
              <h3 className="text-sm font-bold text-text truncate" title={file?.name}>
                {file?.name}
              </h3>
              <div className="flex items-center gap-2 text-xs text-text-muted font-medium mt-1 tabular-nums">
                <span>{formatBytes(file?.size || 0)}</span>
                {totalFrameCount > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-blue font-bold">{totalFrameCount} Frames</span>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="flex items-center gap-2 px-3 min-h-11 text-xs font-semibold rounded-xl bg-bg hover:bg-hover border border-border text-text transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>New GIF</span>
            </button>
          </div>

          {isCapped && (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-warning/10 text-warning border border-warning/20 text-xs font-semibold">
              <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Showing first 100 frames for browser safety</span>
            </div>
          )}

          {gifUrl && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowOriginalPreview(!showOriginalPreview)}
                aria-expanded={showOriginalPreview}
                className="flex items-center justify-between w-full px-3 min-h-11 text-sm font-semibold rounded-xl bg-bg hover:bg-hover border border-border text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <div className="flex items-center gap-2">
                  {showOriginalPreview ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  <span>{showOriginalPreview ? "Hide Original GIF" : "Preview Original GIF"}</span>
                </div>
              </button>

              <AnimatePresence>
                {showOriginalPreview && (
                  <m.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 p-3 rounded-2xl bg-bg border border-border w-full flex justify-center" style={CHECKERBOARD_BG}>
                      <img
                        src={gifUrl}
                        alt="Original GIF"
                        className="max-h-[300px] object-contain rounded-xl"
                      />
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <AnimatePresence>
            {error && (
              <m.div
                role="alert"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="p-4 rounded-2xl bg-error/10 border border-error/20 text-error flex flex-col items-start gap-4"
              >
                <div className="flex items-start gap-3 w-full">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-2 w-full">
                    <h4 className="text-sm font-bold">Frame Extraction Failed</h4>
                    <p className="text-xs text-error/90 leading-relaxed">{error}</p>
                    {error.includes("ImageDecoder") && (
                      <div className="text-xs bg-error/10 p-3 rounded-xl border border-error/20 space-y-1.5 mt-2">
                        <p className="font-semibold">Browser Compatibility Note:</p>
                        <p>
                          Native GIF frame decoding requires the WebCodecs <code className="font-mono bg-error/20 px-1 rounded">ImageDecoder</code> API.
                          This feature is supported in Chrome, Edge, Brave, Opera, and Android Chrome. If you are using Firefox or Safari, please try switching to a Chromium-based browser.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-4 min-h-11 text-sm font-semibold rounded-xl bg-error/20 hover:bg-error/30 transition-colors shrink-0 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Try Another File
                </button>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );

  const optionsPanelContent = (!isExtracting && frames.length > 0) ? (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
         <span className="text-sm font-bold text-text">Selection &amp; Layout</span>
         <span className="text-xs text-text-muted font-semibold tabular-nums" aria-live="polite">
           {selectedIds.size} of {frames.length} selected
         </span>
      </div>
      
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={toggleSelectAll}
          className="flex items-center justify-between px-3 min-h-11 text-sm font-semibold rounded-xl bg-bg hover:bg-hover border border-border text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <span>
            {selectedIds.size === frames.length ? "Deselect All" : "Select All"}
          </span>
          {selectedIds.size === frames.length ? (
            <CheckSquare className="w-4 h-4 text-blue" aria-hidden="true" />
          ) : (
            <Square className="w-4 h-4 text-text-muted" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center justify-between px-3 py-2 bg-bg rounded-xl border border-border">
           <span className="text-sm font-semibold text-text">Columns</span>
           <div className="flex items-center gap-1">
             {[2, 3, 4, 6].map((cols) => (
               <button
                 key={cols}
                 type="button"
                 onClick={() => setColumnCount(cols)}
                 aria-pressed={columnCount === cols}
                 aria-label={`${cols} columns`}
                 className={`min-w-11 min-h-11 px-3 text-xs font-bold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                   columnCount === cols
                     ? "bg-surface text-blue shadow-xs border border-border/50"
                     : "text-text-muted hover:text-text hover:bg-surface/50 border border-transparent"
                 }`}
               >
                 {cols}
               </button>
             ))}
           </div>
        </div>

        <button
          type="button"
          onClick={() => handleDownloadZip()}
          disabled={isZipping || selectedIds.size === 0}
          className="flex items-center justify-center gap-2 px-4 min-h-11 mt-2 text-sm font-bold rounded-xl bg-blue text-white hover:opacity-90 disabled:opacity-50 transition-all shadow-xs w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          {isZipping ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <FileArchive className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {selectedIds.size === frames.length
              ? "Download All as ZIP"
              : `Download Selected ZIP (${selectedIds.size})`}
          </span>
        </button>
      </div>
    </div>
  ) : undefined;

  const outputContent = isExtracting ? (
    <div aria-live="polite" className="flex flex-col items-center justify-center p-12 h-full min-h-[400px] space-y-4 text-center">
      <m.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
        className="w-12 h-12 rounded-full border-4 border-blue/20 border-t-blue"
      />
      <div className="space-y-1">
        <h3 className="text-base font-bold text-text">Extracting Frames</h3>
        <p className="text-xs text-text-muted">{extractProgress}</p>
      </div>
    </div>
  ) : frames.length > 0 ? (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-text">Extracted Frames</h3>
      </div>
      <div
        className="grid gap-4 flex-1 overflow-y-auto pr-1"
        style={{
          gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
        }}
      >
        {frames.map((frame, index) => {
          const isSelected = selectedIds.has(frame.id);
          const isCopied = copiedFrameId === frame.id;

          return (
            <m.div
              key={frame.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.5) }}
              className={`group relative flex flex-col justify-between rounded-2xl bg-bg border transition-all duration-200 overflow-hidden ${
                isSelected
                  ? "border-blue ring-2 ring-blue/20 shadow-xs"
                  : "border-border hover:border-border/80"
              }`}
            >
              {/* Card Header */}
              <div className="flex items-center justify-between p-2.5 border-b border-border/50 bg-bg/50">
                <button
                  type="button"
                  onClick={() => toggleSelectFrame(frame.id)}
                  aria-pressed={isSelected}
                  className="flex items-center gap-2 min-h-11 px-1 text-xs font-bold text-text hover:text-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg"
                >
                  {isSelected ? (
                    <CheckSquare className="w-4 h-4 text-blue shrink-0" aria-hidden="true" />
                  ) : (
                    <Square className="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
                  )}
                  <span className="tabular-nums">Frame #{frame.id}</span>
                </button>
                <span className="text-xs font-medium text-text-muted tabular-nums">
                  {frame.width > 0 ? `${frame.width}×${frame.height}` : ""}
                </span>
              </div>

              {/* Thumbnail area */}
              <button
                type="button"
                onClick={() => setActiveModalIndex(index)}
                aria-label={`Inspect frame ${frame.id}`}
                className="relative flex w-full items-center justify-center p-3 h-48 cursor-pointer overflow-hidden group/thumb focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                style={CHECKERBOARD_BG}
              >
                <img
                  src={frame.url}
                  alt={`Frame ${frame.id}`}
                  className="max-h-full max-w-full object-contain rounded-lg transition-transform duration-200 group-hover/thumb:scale-105"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100 transition-opacity flex items-center justify-center text-white gap-2 font-semibold text-xs">
                  <ZoomIn className="w-5 h-5" aria-hidden="true" />
                  <span>Inspect</span>
                </div>
              </button>

              {/* Card Footer Actions */}
              <div className="flex items-center justify-between p-2.5 bg-surface border-t border-border/50 gap-2">
                <span className="text-xs text-text-muted font-mono pl-1 tabular-nums">
                  {frame.sizeFormatted}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyFrameToClipboard(frame)}
                    title="Copy image to clipboard"
                    aria-label={`Copy frame ${frame.id} to clipboard`}
                    className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-lg bg-bg hover:bg-hover text-text-muted hover:text-text border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {isCopied ? <Check className="w-4 h-4 text-success" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSingleFrame(frame)}
                    title="Download PNG frame"
                    aria-label={`Download frame ${frame.id} as PNG`}
                    className="flex items-center gap-1 min-h-11 px-3 text-xs font-bold rounded-lg bg-blue/10 hover:bg-blue/20 text-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>PNG</span>
                  </button>
                </div>
              </div>
            </m.div>
          );
        })}
      </div>
    </div>
  ) : (
    <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center text-text-muted bg-bg rounded-2xl border border-dashed border-border p-6">
      <Film className="w-12 h-12 opacity-20 mb-4" aria-hidden="true" />
      <p className="text-sm font-medium">Extracted frames will appear here</p>
    </div>
  );

  const infoPanelContent = !file && !isExtracting ? (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="p-5 rounded-3xl bg-surface border border-border space-y-3 shadow-sm">
        <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center font-bold text-base">
          1
        </div>
        <div>
          <h3 className="text-sm font-bold text-text mb-1">Zero Upload</h3>
          <p className="text-xs text-text-muted leading-relaxed">Your GIF stays on your device. Extraction happens inside your browser engine.</p>
        </div>
      </div>
      <div className="p-5 rounded-3xl bg-surface border border-border space-y-3 shadow-sm">
        <div className="w-10 h-10 rounded-xl bg-blue/10 text-blue flex items-center justify-center font-bold text-base">
          2
        </div>
        <div>
          <h3 className="text-sm font-bold text-text mb-1">Full Resolution PNG</h3>
          <p className="text-xs text-text-muted leading-relaxed">Frames are decoded pixel-perfect directly into lossless PNG files.</p>
        </div>
      </div>
      <div className="p-5 rounded-3xl bg-surface border border-border space-y-3 shadow-sm">
        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-base">
          3
        </div>
        <div>
          <h3 className="text-sm font-bold text-text mb-1">ZIP Archive Export</h3>
          <p className="text-xs text-text-muted leading-relaxed">Download individual frames or export all frames bundled as a ZIP package.</p>
        </div>
      </div>
    </div>
  ) : undefined;

  return (
    <>
      <ToolWorkspace
        layout="split"
        input={inputContent}
        optionsPanel={optionsPanelContent}
        output={outputContent}
        infoPanel={infoPanelContent}
      />

      {/* Lightbox / Frame Inspection Modal */}
      <AnimatePresence>
        {activeModalFrame && activeModalIndex !== null && (
          <m.div
            ref={modalRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Frame ${activeModalFrame.id} of ${frames.length}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-modal flex items-center justify-center p-4 outline-none"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close frame inspection modal"
              onClick={() => setActiveModalIndex(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-xs cursor-default"
            />
            <m.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative z-content max-w-4xl w-full bg-surface border border-border rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-bg/50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue/10 text-blue flex items-center justify-center font-bold text-xs tabular-nums">
                    #{activeModalFrame.id}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-text tabular-nums">
                      Frame {activeModalFrame.id} of {frames.length}
                    </h3>
                    <p className="text-xs text-text-muted font-mono tabular-nums">
                      {activeModalFrame.width}×{activeModalFrame.height} px • {activeModalFrame.sizeFormatted}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyFrameToClipboard(activeModalFrame)}
                    className="flex items-center gap-1.5 px-3 min-h-11 text-xs font-semibold rounded-xl bg-bg hover:bg-hover border border-border text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {copiedFrameId === activeModalFrame.id ? (
                      <>
                        <Check className="w-4 h-4 text-success" aria-hidden="true" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>Copy Image</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadSingleFrame(activeModalFrame)}
                    className="flex items-center gap-1.5 px-3 min-h-11 text-xs font-bold rounded-xl bg-blue text-white hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download PNG</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModalIndex(null)}
                    aria-label="Close frame inspection modal"
                    className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-bg hover:bg-hover text-text-muted hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Modal Body / Image View */}
              <div
                className="relative flex-1 flex items-center justify-center p-8 overflow-auto min-h-[300px]"
                style={CHECKERBOARD_BG}
              >
                {/* Previous Frame Button */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveModalIndex(activeModalIndex > 0 ? activeModalIndex - 1 : frames.length - 1)
                  }
                  aria-label="Previous frame"
                  className="absolute left-4 min-w-11 min-h-11 p-3 rounded-full bg-surface/90 border border-border shadow-md text-text hover:bg-surface transition-all z-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  title="Previous Frame (Left Arrow)"
                >
                  <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                </button>

                <img
                  src={activeModalFrame.url}
                  alt={`Frame ${activeModalFrame.id}`}
                  className="max-h-[65vh] max-w-full object-contain rounded-2xl shadow-lg"
                />

                {/* Next Frame Button */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveModalIndex(activeModalIndex < frames.length - 1 ? activeModalIndex + 1 : 0)
                  }
                  aria-label="Next frame"
                  className="absolute right-4 min-w-11 min-h-11 p-3 rounded-full bg-surface/90 border border-border shadow-md text-text hover:bg-surface transition-all z-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  title="Next Frame (Right Arrow)"
                >
                  <ChevronRight className="w-6 h-6" aria-hidden="true" />
                </button>
              </div>

              {/* Modal Footer Navigation */}
              <div className="flex items-center justify-between px-6 py-3 border-t border-border bg-bg/50 text-xs text-text-muted tabular-nums">
                <span>Tip: Use Left &amp; Right Arrow keys to navigate frames</span>
                <span>
                  {activeModalIndex + 1} / {frames.length}
                </span>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
