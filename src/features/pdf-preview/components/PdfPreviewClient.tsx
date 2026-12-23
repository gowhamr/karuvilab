"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { formatError } from "@/src/lib/formatError";
import { logger } from "@/src/lib/logger";
import { Loader2, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Download } from "lucide-react";

export default function PdfPreviewClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    
    setFile(f);
    if (fileUrl) revokeUrl(fileUrl);
    setFileUrl(createUrl(f));
    setError("");
    setIsProcessing(true);
    
    try {
      const pdfjsLib = await import("pdfjs-dist");
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
      const version = pdfjsLib.version || '6.2.108';
      const workerUrl = typeof window !== 'undefined'
        ? `${window.location.origin}${basePath}/pdf.worker.min.mjs?v=${version}`
        : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
      if (pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
        (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      
      const buffer = await f.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
      setPdfDoc(doc);
      setNumPages(doc.numPages);
      setCurrentPage(1);
      setScale(1.0);
    } catch (e: any) {
      setError(formatError(e) || "Failed to load PDF.");
    } finally {
      setIsProcessing(false);
    }
  }, [fileUrl, createUrl, revokeUrl]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let active = true;
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (!active || !canvasRef.current) return;

        const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
        const cssViewport = page.getViewport({ scale });
        const pixelViewport = page.getViewport({ scale: scale * dpr });

        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.width = Math.floor(pixelViewport.width);
        canvas.height = Math.floor(pixelViewport.height);
        canvas.style.width = `${cssViewport.width}px`;
        canvas.style.height = `${cssViewport.height}px`;

        renderTask = page.render({
          canvasContext: context,
          viewport: pixelViewport,
        });
        await renderTask?.promise;
      } catch (e: unknown) {
        if (active && (e as { name?: string })?.name !== "RenderingCancelledException") {
          logger.error("Error rendering PDF preview page", { toolId: "pdf-preview", error: e });
        }
      }
    };

    renderPage();
    return () => {
      active = false;
      try {
        renderTask?.cancel?.();
      } catch {}
    };
  }, [pdfDoc, currentPage, scale]);

  const handleClosePdf = () => {
    try {
      pdfDoc?.destroy?.();
    } catch {}
    if (fileUrl) revokeUrl(fileUrl);
    setPdfDoc(null);
    setFile(null);
    setFileUrl(null);
    setNumPages(0);
    setCurrentPage(1);
    setError("");
  };

  const handleZoomIn = () => setScale(s => Math.min(s + 0.25, 3.0));
  const handleZoomOut = () => setScale(s => Math.max(s - 0.25, 0.5));
  const handlePrevPage = () => setCurrentPage(p => Math.max(p - 1, 1));
  const handleNextPage = () => setCurrentPage(p => Math.min(p + 1, numPages));

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      {!pdfDoc && (
        <DropZone
          onFilesSelected={handleFiles}
          accept=".pdf,application/pdf"
          multiple={false}
          title={file ? file.name : "Drop a PDF here to preview"}
          description={file ? `${(file.size / 1024).toFixed(0)} KB` : "View your PDF securely offline"}
          icon={<div className="text-4xl">{file ? "📄" : "🔍"}</div>}
        />
      )}

      {error && (
        <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-xl text-error text-sm font-bold">
          {error}
        </div>
      )}

      {isProcessing && !pdfDoc && (
        <div role="status" aria-live="polite" className="p-4 bg-surface border border-border rounded-xl flex items-center justify-center gap-3 text-sm text-text-3 font-bold uppercase tracking-widest">
          <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
          Loading PDF...
        </div>
      )}

      {pdfDoc && (
        <div className="bg-surface border border-border rounded-3xl overflow-hidden flex flex-col shadow-sm" aria-live="polite">
          <div className="p-3 border-b border-border bg-bg flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleClosePdf} className="min-h-11 px-3 py-1.5 bg-surface-elevated hover:bg-border border border-border text-text rounded-lg text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">
                Close
              </button>
              <span className="text-sm font-bold text-text-2 truncate max-w-[200px]" title={file?.name}>{file?.name}</span>
            </div>
            
            <div className="flex items-center gap-4 bg-surface rounded-xl p-1 border border-border">
              <div className="flex items-center gap-1 border-r border-border pr-3">
                <button
                  type="button"
                  onClick={handleZoomOut} 
                  disabled={scale <= 0.5}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center p-1.5 text-text-3 hover:text-primary hover:bg-primary/10 rounded-lg disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  aria-label="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="text-xs font-bold text-text-2 w-12 text-center tabular-nums">{Math.round(scale * 100)}%</span>
                <button
                  type="button"
                  onClick={handleZoomIn} 
                  disabled={scale >= 3.0}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center p-1.5 text-text-3 hover:text-primary hover:bg-primary/10 rounded-lg disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              
              <div className="flex items-center gap-2 pl-1 pr-2">
                <button
                  type="button"
                  onClick={handlePrevPage} 
                  disabled={currentPage <= 1}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center p-1.5 text-text-3 hover:text-primary hover:bg-primary/10 rounded-lg disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  aria-label="Previous Page"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="text-xs font-bold text-text-2 tabular-nums">
                  {currentPage} <span className="text-text-4">/ {numPages}</span>
                </span>
                <button
                  type="button"
                  onClick={handleNextPage} 
                  disabled={currentPage >= numPages}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center p-1.5 text-text-3 hover:text-primary hover:bg-primary/10 rounded-lg disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  aria-label="Next Page"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            
            {fileUrl && (
              <a 
                href={fileUrl} 
                download={file?.name}
                className="min-h-11 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download
              </a>
            )}
          </div>
          
          <div className="bg-surface-elevated w-full min-h-[60vh] max-h-[80vh] overflow-auto flex items-center justify-center p-6 relative">
            <canvas 
              ref={canvasRef} 
              className="bg-white shadow-xl max-w-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
