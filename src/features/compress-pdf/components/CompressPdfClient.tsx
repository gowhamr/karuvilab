"use client";
import { useState, useCallback, useRef } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useBatchStore, BatchItem } from "@/src/store/useBatchStore";
import { BatchQueue } from "@/components/ui/BatchQueue";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { formatError } from "@/src/lib/formatError";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";
import { useWorkflowInput } from "@/src/lib/hooks/useWorkflowInput";
import { workerManager } from "@/src/workers/manager";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

const toolId = "compress-pdf";

type CompressionLevel = "low" | "medium" | "high";

const MAX_DIMENSION_OPTIONS = [800, 1200, 1600, 2000, 2400] as const;
type MaxDimensionOption = (typeof MAX_DIMENSION_OPTIONS)[number];
const DEFAULT_MAX_DIMENSION: MaxDimensionOption = 1600;
const DEFAULT_JPEG_QUALITY = 0.7;

interface CompressResult {
  name: string;
  originalSize: number;
  compressedSize: number;
  url: string;
  blob: Blob;
}

const COMPRESSION_LEVELS: { value: CompressionLevel; label: string; description: string }[] = [
  { value: "low", label: "Low", description: "Fastest — minimal size reduction, preserves all metadata" },
  { value: "medium", label: "Medium", description: "Balanced — object stream compression + strip metadata" },
  { value: "high", label: "High", description: "Maximum — deep re-encoding + orphan removal + strip all metadata" },
];

export default function CompressPdfClient() {
  const { createUrl } = useObjectUrlManager();
  const [isProcessing, setIsProcessing] = useState(false);
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>("medium");
  const [downsampleEnabled, setDownsampleEnabled] = useState(false);
  const [maxDimensionPx, setMaxDimensionPx] = useState<MaxDimensionOption>(DEFAULT_MAX_DIMENSION);
  const [jpegQuality, setJpegQuality] = useState(DEFAULT_JPEG_QUALITY);
  const [rasterizePages, setRasterizePages] = useState(false);
  const processingRef = useRef(false);

  const addItems = useBatchStore((state) => state.addItems);
  const startProcessing = useBatchStore((state) => state.startProcessing);
  const updateItem = useBatchStore((state) => state.updateItem);
  const { toast } = useToast();

  const compressSingle = useCallback(
    async (item: BatchItem): Promise<CompressResult> => {
      try {
        updateItem(toolId, item.id, { message: "Loading PDF..." });
        const bytes = await item.file.arrayBuffer();
        const downsampleOptions = downsampleEnabled
          ? {
              enabled: true,
              maxDimensionPx,
              jpegQuality,
              rasterizePages,
            }
          : undefined;

        const outBytes = await workerManager.compressPdf(
          bytes,
          compressionLevel,
          (progress) =>
            updateItem(toolId, item.id, {
              message: progress.message || "Processing...",
              progress: progress.percent,
            }),
          item.abortController?.signal,
          downsampleOptions
        );
        const safeBytes = new Uint8Array(outBytes);
        const blob = new Blob([safeBytes], { type: "application/pdf" });

        const name = item.file.name.replace(/\.pdf$/i, "") + "-compressed.pdf";
        const url = createUrl(blob);

        return {
          name,
          originalSize: item.file.size,
          compressedSize: blob.size,
          url,
          blob,
        };
      } catch (e: unknown) {
        throw new Error(formatError(e));
      }
    },
    [compressionLevel, downsampleEnabled, maxDimensionPx, jpegQuality, rasterizePages, createUrl, updateItem]
  );

  const handleFiles = useCallback(
    (files: FileList | File[]) => {
      if (!files || files.length === 0) return;

      const validFiles: File[] = [];
      const fileArray = Array.from(files);

      for (const file of fileArray) {
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
          toast(`Invalid file type: ${file.name}. Only PDFs are allowed.`, "error");
          continue;
        }
        if (file.size > MAX_FILE_SIZE) {
          toast(`File too large: ${file.name}. Maximum size is 100MB.`, "error");
          continue;
        }
        validFiles.push(file);
      }

      if (validFiles.length > 0) {
        addItems(toolId, validFiles);
      }
    },
    [addItems, toast]
  );

  useWorkflowInput(handleFiles);

  const processAll = useCallback(async () => {
    if (processingRef.current || isProcessing) return;
    processingRef.current = true;
    setIsProcessing(true);
    try {
      await startProcessing(toolId, compressSingle);
    } finally {
      setIsProcessing(false);
      processingRef.current = false;
    }
  }, [isProcessing, startProcessing, compressSingle]);

  const downloadOne = useCallback((item: BatchItem) => {
    if (item.result) {
      const a = document.createElement("a");
      a.href = item.result.url;
      a.download = item.result.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }, []);

  return (
    <div className="space-y-8">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      <ToolWorkspace
        layout="split"
        input={
          <div className="flex flex-col h-full space-y-4">
            <h3 className="text-sm font-bold text-text-2 px-1">Input Files</h3>
            <DropZone
              onFilesSelected={handleFiles}
              accept=".pdf,application/pdf"
              multiple
              title={
                <>
                  <span className="hidden sm:inline">Drop PDF files here</span>
                  <span className="sm:hidden">Select PDF files</span>
                </>
              }
              description="Supports multiple PDFs up to 100MB"
              icon={
                <div className="text-4xl" aria-hidden="true">
                  📄
                </div>
              }
              className="flex-1 min-h-[200px]"
            />
          </div>
        }
        optionsPanel={
          <div className="space-y-4">
            <div className="space-y-1 px-1">
              <h3 className="text-sm font-bold text-text-2">Compression Level</h3>
              <p className="text-xs text-text-4 font-medium">
                Choose how aggressively to compress your PDFs
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3" role="group" aria-label="Compression Level">
              {COMPRESSION_LEVELS.map((level) => (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => setCompressionLevel(level.value)}
                  disabled={isProcessing}
                  className={`
                    min-h-11 relative flex flex-col gap-1.5 p-4 rounded-xl border-2 text-left transition-colors
                    outline-none focus-visible:ring-2 focus-visible:ring-border-focus
                    disabled:opacity-50 disabled:cursor-not-allowed
                    ${
                      compressionLevel === level.value
                        ? "border-blue bg-blue/5 shadow-sm shadow-blue/10"
                        : "border-border hover:border-blue/30 bg-bg"
                    }
                  `}
                  aria-pressed={compressionLevel === level.value}
                  aria-label={`${level.label} compression: ${level.description}`}
                >
                  <div className="flex items-center gap-2">
                    <div
                      aria-hidden="true"
                      className={`
                        w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors
                        ${
                          compressionLevel === level.value
                            ? "border-blue bg-blue"
                            : "border-text-4/30"
                        }
                      `}
                    >
                      {compressionLevel === level.value && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <span
                      className={`
                        text-sm font-black tracking-tight
                        ${compressionLevel === level.value ? "text-blue" : "text-text"}
                      `}
                    >
                      {level.label}
                    </span>
                  </div>
                  <p className="text-xs text-text-4 font-medium leading-relaxed pl-6">
                    {level.description}
                  </p>
                </button>
              ))}
            </div>

            <div className="pt-4 border-t border-border space-y-4 min-w-0 max-w-full">
              <div className="space-y-1 px-1">
                <h3 className="text-sm font-bold text-text-2">Image Downsampling</h3>
                <p className="text-xs text-text-4 font-medium">
                  Optional lossy compression for large images or scanned PDFs
                </p>
              </div>

              <label
                htmlFor="compress-pdf-downsample-toggle"
                className={`min-h-11 min-w-0 max-w-full flex items-start gap-3 p-3 rounded-xl border border-border bg-bg transition-colors cursor-pointer ${
                  isProcessing ? "opacity-50 cursor-not-allowed" : "hover:border-blue/30"
                }`}
              >
                <input
                  id="compress-pdf-downsample-toggle"
                  type="checkbox"
                  checked={downsampleEnabled}
                  disabled={isProcessing}
                  onChange={(e) => setDownsampleEnabled(e.target.checked)}
                  aria-describedby="compress-pdf-downsample-help"
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-blue outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:cursor-not-allowed"
                />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-sm font-semibold text-text">
                    Downsample embedded images
                  </span>
                  <span id="compress-pdf-downsample-help" className="block text-xs text-text-4 leading-relaxed">
                    Off by default. Re-encodes unmasked embedded JPEG streams &ge; 8 KB in place while preserving selectable text and links.
                  </span>
                </span>
              </label>

              {downsampleEnabled && (
                <div className="space-y-4 p-3 rounded-xl border border-border bg-bg/60 min-w-0 max-w-full">
                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor="compress-pdf-max-dimension"
                      className="block text-xs font-semibold text-text-2"
                    >
                      Max Image Dimension
                    </label>
                    <select
                      id="compress-pdf-max-dimension"
                      value={maxDimensionPx}
                      disabled={isProcessing}
                      onChange={(e) => {
                        const selected = MAX_DIMENSION_OPTIONS.find(
                          (option) => option === Number(e.target.value)
                        );
                        if (selected !== undefined) setMaxDimensionPx(selected);
                      }}
                      className="w-full min-h-11 min-w-0 max-w-full px-3 rounded-xl border border-border bg-bg text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {MAX_DIMENSION_OPTIONS.map((dim) => (
                        <option key={dim} value={dim}>
                          {dim} px
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <label
                        htmlFor="compress-pdf-jpeg-quality"
                        className="text-xs font-semibold text-text-2"
                      >
                        JPEG Quality
                      </label>
                      <span
                        className="text-xs font-mono font-semibold text-text tabular-nums shrink-0"
                        aria-live="polite"
                      >
                        {Math.round(jpegQuality * 100)}%
                      </span>
                    </div>
                    <input
                      id="compress-pdf-jpeg-quality"
                      type="range"
                      min={0.25}
                      max={0.95}
                      step={0.05}
                      value={jpegQuality}
                      disabled={isProcessing}
                      onChange={(e) => setJpegQuality(Number(e.target.value))}
                      aria-valuetext={`${Math.round(jpegQuality * 100)}%`}
                      className="w-full min-h-11 min-w-0 max-w-full accent-blue cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                    <div className="flex justify-between text-xs text-text-4">
                      <span>25% (smaller)</span>
                      <span>95% (sharper)</span>
                    </div>
                  </div>

                  <label
                    htmlFor="compress-pdf-rasterize-toggle"
                    className={`min-h-11 min-w-0 max-w-full flex items-start gap-3 p-3 rounded-xl border border-border bg-bg transition-colors cursor-pointer ${
                      isProcessing ? "opacity-50 cursor-not-allowed" : "hover:border-warning/40"
                    }`}
                  >
                    <input
                      id="compress-pdf-rasterize-toggle"
                      type="checkbox"
                      checked={rasterizePages}
                      disabled={isProcessing}
                      onChange={(e) => setRasterizePages(e.target.checked)}
                      aria-describedby="compress-pdf-rasterize-help"
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-blue outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:cursor-not-allowed"
                    />
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block text-sm font-semibold text-text">
                        Full-page rasterization (for scanned PDFs)
                      </span>
                      <span id="compress-pdf-rasterize-help" className="block text-xs text-text-4 leading-relaxed">
                        Renders every page as a flat JPEG via pdfjs-dist. Useful for scanned or Flate-heavy PDFs.
                      </span>
                    </span>
                  </label>

                  {rasterizePages && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning-text text-xs leading-relaxed min-w-0 max-w-full"
                    >
                      <strong className="font-semibold">Warning:</strong> Full-page rasterization via{" "}
                      <code>pdfjs-dist</code> renders every page to a flat JPEG image —{" "}
                      <strong>selectable text, vector sharpness, links, and form fields will be lost</strong>.
                      Document metadata is also stripped and object streams are enabled regardless of compression level.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        }
        output={
          <div className="flex flex-col h-full">
            <h3 className="text-sm font-bold text-text-2 mb-4 px-1">Queue &amp; Results</h3>
            <div className="flex-1">
              <BatchQueue
                toolId={toolId}
                isProcessing={isProcessing}
                onProcess={processAll}
                onDownload={downloadOne}
                processLabel="Compress All"
              />
            </div>
          </div>
        }
        infoPanel={
          <div className="space-y-6">
            <div className="p-4 bg-warning/10 border border-warning/30 rounded-2xl text-sm text-warning-text leading-relaxed space-y-2 min-w-0 max-w-full">
              <p className="font-semibold">How compression modes differ:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Structural compression</strong> (default): upgrades object streams and strips metadata on Medium/High (with orphan removal on High), preserving all text, vectors, links, form fields, and images.
                </li>
                <li>
                  <strong>In-place downsampling</strong> (optional): targets unmasked embedded JPEG (<code>/DCTDecode</code>) streams &ge; 8 KB using <code>OffscreenCanvas</code> while keeping selectable vector text and links intact. Masked, CMYK, exotic JPEG, and lossless Flate-encoded PNG images are safely skipped, and streams are only replaced when smaller.
                </li>
                <li>
                  <strong>Full-page rasterization</strong> (optional): shrinks scanned or Flate-heavy PDFs via <code>pdfjs-dist</code>, at the cost of converting text, vectors, links, and form fields into flat JPEG images (metadata is cleared and object streams are enabled).
                </li>
              </ul>
            </div>
            <WorkflowSuggestions />
          </div>
        }
      />
    </div>
  );
}
