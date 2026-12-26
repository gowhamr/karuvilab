"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { Loader2, MousePointer2, Type, PenTool, Square, Image as ImageIcon, Eraser, Download, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ZoomIn, ZoomOut, Undo2, Signature as SignatureIcon, ArrowUpRight, Highlighter } from "lucide-react";
import ThumbnailSidebar from "./ThumbnailSidebar";
import EditorCanvas from "./EditorCanvas";
import AnnotationProperties from "./AnnotationProperties";
import SignatureModal from "./SignatureModal";
import { useEditorStore } from "../store";
import { useProgress } from "@/src/contexts/ProgressContext";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { getSignature } from "../utils/signature-db";
import { exportRasterRedactedPdf } from "../utils/raster-redact";

interface PdfWorkspaceProps {
  file: File;
  onClear: () => void;
}

export default function PdfWorkspace({ file, onClear }: PdfWorkspaceProps) {
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentPageId, setCurrentPageId] = useState("1");
  const [showThumbnails, setShowThumbnails] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);
  
  const initPages = useEditorStore(s => s.initPages);
  const pages = useEditorStore(s => s.pages);
  const zoom = useEditorStore(s => s.zoom);
  const setZoom = useEditorStore(s => s.setZoom);
  const undoStack = useEditorStore(s => s.undoStack);
  const activeTool = useEditorStore(s => s.activeTool);
  const hasBlackouts = useEditorStore(s => s.annotations.some(a => a.type === 'blackout'));
  const [rasterizeRedacted, setRasterizeRedacted] = useState(true);
  const [rasterizeAllPages, setRasterizeAllPages] = useState(false);
  
  const activePages = pages.filter(p => !p.isDeleted);
  const displayIndex = activePages.findIndex(p => p.id === currentPageId) + 1;
  const numActivePages = activePages.length;

  const [pageInput, setPageInput] = useState<string>(String(displayIndex));

  useEffect(() => {
    setPageInput(String(displayIndex > 0 ? displayIndex : 1));
  }, [displayIndex]);

  const handlePageJump = useCallback((val: string) => {
    const num = parseInt(val, 10);
    if (!isNaN(num) && num >= 1 && num <= numActivePages) {
      setCurrentPageId(activePages[num - 1]!.id);
    } else {
      setPageInput(String(displayIndex > 0 ? displayIndex : 1));
    }
  }, [activePages, numActivePages, displayIndex]);

  const goToFirstPage = useCallback(() => {
    if (activePages.length > 0) setCurrentPageId(activePages[0]!.id);
  }, [activePages]);

  const goToLastPage = useCallback(() => {
    if (activePages.length > 0) setCurrentPageId(activePages[activePages.length - 1]!.id);
  }, [activePages]);

  const goToPrevPage = useCallback(() => {
    const currentIndex = activePages.findIndex(p => p.id === currentPageId);
    if (currentIndex > 0) {
      setCurrentPageId(activePages[currentIndex - 1]!.id);
    }
  }, [activePages, currentPageId]);

  const goToNextPage = useCallback(() => {
    const currentIndex = activePages.findIndex(p => p.id === currentPageId);
    if (currentIndex < activePages.length - 1) {
      setCurrentPageId(activePages[currentIndex + 1]!.id);
    }
  }, [activePages, currentPageId]);
  
  const handleZoomIn = useCallback(() => {
    setZoom(Math.min(zoom + 0.25, 3.0));
  }, [zoom, setZoom]);
  
  const handleZoomOut = useCallback(() => {
    setZoom(Math.max(zoom - 0.25, 0.5));
  }, [zoom, setZoom]);
  
  const handleZoomReset = useCallback(() => {
    setZoom(1.0);
  }, [setZoom]);
  
  const handleUndo = useCallback(() => {
    useEditorStore.getState().undo();
  }, []);

  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();
  const { createUrl, revokeUrl } = useObjectUrlManager();

  useEffect(() => {
    if (activePages.length > 0 && displayIndex === 0) {
      setCurrentPageId(activePages[0]!.id);
    }
  }, [activePages, displayIndex]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const currentPageData = pages.find(p => p.id === currentPageId);
    if (!currentPageData) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      useEditorStore.getState().addAnnotation({
        id: Date.now().toString(),
        pageIndex: currentPageData.originalIndex,
        type: 'image',
        dataUrl,
        x: 40, y: 40, 
        width: 20, height: 20, 
      } as any);
      useEditorStore.getState().setActiveTool('select');
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  
  const handleExport = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Preparing to export...");
    setProgress(0);
    let succeeded = false;

    try {
      const bytes = await file.arrayBuffer();
      const activeState = pages.filter(p => !p.isDeleted).map(p => ({ originalIndex: p.originalIndex, rotation: p.rotation }));
      const annotations = useEditorStore.getState().annotations;
      const useRasterRedact = Boolean(
        pdfDoc && rasterizeRedacted && (annotations.some(a => a.type === 'blackout') || rasterizeAllPages)
      );

      const outBytes = useRasterRedact
        ? await exportRasterRedactedPdf(pdfDoc, bytes, activeState, annotations, {
            rasterizeAllPages,
            stripDocumentMetadata: true,
            signal: controller.signal,
            onProgress: (p) => {
              setStage(p.message || "Rasterizing...");
              setProgress(p.percent);
            },
          })
        : await workerManager.exportPdfEditor(
            bytes,
            activeState,
            annotations,
            (p) => {
              setStage(p.message || "Exporting...");
              setProgress(p.percent);
            },
            controller.signal
          );
      
      const blob = new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.pdf$/i, "") + (useRasterRedact ? "-redacted.pdf" : "-edited.pdf");
      a.click();
      setTimeout(() => revokeUrl(url), 1000);
      succeeded = true;
    } catch (e: any) {
      if (e.name !== "AbortError" && e.message !== "Task cancelled") {
        setError(e?.message || "Failed to export PDF.");
      }
      finishProcessing(false, e);
    } finally {
      if (succeeded) finishProcessing(true);
      abortControllerRef.current = null;
    }
  };
  
  const handleClear = useCallback(() => {
    useEditorStore.getState().reset();
    onClear();
  }, [onClear]);

  useEffect(() => {
    let active = true;
    let loadingTask: any = null;

    const loadPdf = async () => {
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

        let buffer: ArrayBuffer | null = await file.arrayBuffer();
        if (!active) {
          buffer = null;
          return;
        }
        
        useEditorStore.getState().reset();

        loadingTask = pdfjsLib.getDocument({ data: buffer });
        buffer = null; 
        
        const doc = await loadingTask.promise;
        if (!active) return;

        setPdfDoc(doc);
        initPages(doc.numPages);
      } catch (err: any) {
        if (active) setError(err.message || "Failed to load PDF");
      }
    };

    loadPdf();

    return () => {
      active = false;
      if (loadingTask) {
        try {
          loadingTask.destroy();
        } catch (e) {}
      }
    };
  }, [file, initPages]);
  
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-') {
        handleZoomOut();
      } else if (e.key === '0') {
        handleZoomReset();
      } else if (e.key === 'ArrowLeft') {
        goToPrevPage();
      } else if (e.key === 'ArrowRight') {
        goToNextPage();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleZoomIn, handleZoomOut, handleZoomReset, goToPrevPage, goToNextPage]);

  if (error) {
    return (
      <div role="alert" className="p-4 sm:p-8 text-center bg-error/10 rounded-2xl border border-error/20">
        <p className="text-error font-bold mb-4">{error}</p>
        <button type="button" onClick={handleClear} className="min-h-11 px-6 py-3 bg-bg rounded-xl border border-border text-sm font-bold text-text-2 hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">Back</button>
      </div>
    );
  }

  if (!pdfDoc) {
    return (
      <div className="flex flex-col items-center justify-center h-[600px] bg-surface border border-border rounded-4xl shadow-sm">
        <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" aria-hidden="true" />
        <p className="text-text-2 font-bold animate-pulse uppercase tracking-wider text-sm">Parsing PDF...</p>
      </div>
    );
  }

  if (activePages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[600px] bg-surface border border-border rounded-4xl shadow-sm space-y-4">
        <div className="text-4xl" aria-hidden="true">🗑️</div>
        <p className="text-text-2 font-bold text-lg">All pages deleted</p>
        <button type="button" onClick={handleClear} className="min-h-11 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-bold shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">Start Over</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row h-[calc(100vh-140px)] min-h-[600px] border border-border rounded-4xl overflow-hidden bg-bg shadow-sm">
      <ThumbnailSidebar 
        pdfDoc={pdfDoc}
        currentPageId={currentPageId} 
        onSelectPage={setCurrentPageId}
        className={showThumbnails ? 'flex' : 'hidden sm:flex'}
      />
      
      <div className="flex-1 bg-surface-elevated relative flex flex-col min-w-0">
        {/* Top toolbar */}
        <div className="border-b border-border bg-surface flex flex-col sm:flex-row sm:flex-wrap items-center justify-between p-2 sm:px-4 z-content relative gap-2 sm:gap-2 sm:min-h-14 py-2">
          
          {/* Row 1 (mobile only) / Left section on Desktop */}
          <div className="flex items-center justify-between w-full sm:w-auto gap-2">
            <span className="text-sm font-bold text-text-2 truncate max-w-[200px] sm:max-w-[150px] lg:max-w-[300px]">{file.name}</span>
            <div className="flex sm:hidden items-center gap-2">
              <button
                type="button"
                aria-pressed={showThumbnails}
                onClick={() => setShowThumbnails(!showThumbnails)}
                className="px-3 py-2 min-w-[44px] min-h-[44px] flex items-center justify-center bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-bold uppercase tracking-widest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                aria-label={showThumbnails ? 'Hide Pages' : 'Show Pages'}
              >
                {showThumbnails ? 'Hide' : 'Pages'}
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-text-4 hover:text-error transition-colors p-2 text-sm font-bold bg-bg rounded-xl border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                title="Close PDF"
                aria-label="Close PDF"
              >
                ✕
              </button>
            </div>
          </div>
          
          {/* Row 2: Page navigation controls */}
          <div className="flex items-center justify-center gap-1 sm:gap-2 w-full sm:w-auto order-2 sm:order-none my-1 sm:my-0">
            <button
              type="button"
              onClick={goToFirstPage}
              disabled={displayIndex <= 1}
              className="p-2 sm:p-1 min-w-[44px] sm:min-w-0 min-h-[44px] sm:min-h-0 flex items-center justify-center bg-bg border border-border rounded-xl sm:rounded-md text-text hover:bg-surface-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors max-[359px]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              title="First Page"
              aria-label="First Page"
            >
              <ChevronsLeft className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goToPrevPage}
              disabled={displayIndex <= 1}
              className="p-2 sm:p-1 min-w-[44px] sm:min-w-0 min-h-[44px] sm:min-h-0 flex items-center justify-center bg-bg border border-border rounded-xl sm:rounded-md text-text hover:bg-surface-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              title="Previous Page"
              aria-label="Previous Page"
            >
              <ChevronLeft className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-1 bg-bg border border-border rounded-xl sm:rounded-md px-2 sm:px-1.5 py-1 sm:py-0.5 shrink-0 h-[44px] sm:h-auto">
              <span className="text-xs font-bold text-text-muted hidden min-[360px]:inline">Page</span>
              <input
                type="number"
                min={1}
                max={numActivePages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handlePageJump(pageInput);
                }}
                onBlur={() => handlePageJump(pageInput)}
                aria-label="Target Page Number"
                className="w-12 sm:w-10 text-center text-sm sm:text-xs font-bold text-text bg-surface-elevated border border-border/60 rounded px-1 py-1 sm:py-0.5 tabular-nums focus:outline-none focus:ring-1 focus:ring-primary h-8 sm:h-auto"
              />
              <span className="text-xs font-bold text-text-muted tabular-nums">/ {numActivePages}</span>
            </div>
            <button
              type="button"
              onClick={goToNextPage}
              disabled={displayIndex >= numActivePages}
              className="p-2 sm:p-1 min-w-[44px] sm:min-w-0 min-h-[44px] sm:min-h-0 flex items-center justify-center bg-bg border border-border rounded-xl sm:rounded-md text-text hover:bg-surface-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              title="Next Page"
              aria-label="Next Page"
            >
              <ChevronRight className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goToLastPage}
              disabled={displayIndex >= numActivePages}
              className="p-2 sm:p-1 min-w-[44px] sm:min-w-0 min-h-[44px] sm:min-h-0 flex items-center justify-center bg-bg border border-border rounded-xl sm:rounded-md text-text hover:bg-surface-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors max-[359px]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              title="Last Page"
              aria-label="Last Page"
            >
              <ChevronsRight className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
            </button>
            
            <div className="hidden sm:block w-px h-6 bg-border mx-1"></div>
            
            {/* Zoom Controls Desktop */}
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                className="p-1 bg-bg border border-border rounded-md text-text hover:bg-surface-elevated disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                className="w-12 text-center text-xs font-bold text-text hover:text-primary transition-colors tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                title="Reset Zoom"
                aria-label="Reset Zoom"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 3.0}
                className="p-1 bg-bg border border-border rounded-md text-text hover:bg-surface-elevated disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          
          {/* Row 3: Tool buttons — scrollable horizontal on mobile */}
          <div className="flex items-center overflow-x-auto pb-1 sm:pb-0 w-full sm:w-auto order-3 sm:order-none gap-2 no-scrollbar">
            {/* Zoom Controls Mobile */}
            <div className="flex sm:hidden items-center gap-1 bg-bg p-1 rounded-xl border border-border mr-1 shrink-0">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-surface-elevated disabled:opacity-30 text-text"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                className="text-xs font-bold text-text w-10 text-center min-h-[44px] tabular-nums"
                aria-label="Reset Zoom"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 3.0}
                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-surface-elevated disabled:opacity-30 text-text"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            
            <div className="flex items-center gap-1 sm:gap-2 bg-bg p-1 rounded-xl border border-border shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="p-2 sm:p-1.5 min-w-[44px] sm:min-w-0 min-h-[44px] sm:min-h-0 flex items-center justify-center rounded-lg transition-colors text-text-4 hover:bg-surface-elevated hover:text-text disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
              >
                <Undo2 className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
              </button>
              <div className="w-px h-6 bg-border mx-1"></div>
              
              {[
                { id: 'select', icon: MousePointer2, label: 'Select' },
                { id: 'highlight', icon: Highlighter, label: 'Highlight' },
                { id: 'text', icon: Type, label: 'Text' },
                { id: 'draw', icon: PenTool, label: 'Draw' },
                { id: 'shape', icon: Square, label: 'Shape' },
                { id: 'arrow', icon: ArrowUpRight, label: 'Arrow' },
                { id: 'image', icon: ImageIcon, label: 'Image' },
                { id: 'signature', icon: SignatureIcon, label: 'Signature' },
                { id: 'blackout', icon: Eraser, label: 'Black Out' }
              ].map(tool => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    aria-pressed={activeTool === tool.id}
                    onClick={() => {
                      if (tool.id === 'image') {
                        fileInputRef.current?.click();
                      } else if (tool.id === 'signature') {
                        getSignature().then(sig => {
                          if (sig) {
                            useEditorStore.getState().setActiveTool('signature');
                          } else {
                            useEditorStore.getState().setSignatureModalOpen(true);
                          }
                        });
                      } else {
                        useEditorStore.getState().setActiveTool(tool.id as any);
                      }
                    }}
                    onDoubleClick={() => {
                      if (tool.id === 'signature') {
                        useEditorStore.getState().setSignatureModalOpen(true);
                      }
                    }}
                    className={`p-2 sm:p-1.5 min-w-[44px] sm:min-w-0 min-h-[44px] sm:min-h-0 rounded-lg transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${activeTool === tool.id ? 'bg-primary text-primary-foreground' : 'text-text-4 hover:bg-surface-elevated'}`}
                    title={tool.label}
                    aria-label={tool.label}
                  >
                    <Icon className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
                    <span className="hidden min-[400px]:inline text-xs font-medium pr-1">{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          
          {/* Desktop Right Side */}
          <div className="hidden sm:flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              aria-pressed={showThumbnails}
              onClick={() => setShowThumbnails(!showThumbnails)}
              className="px-2 py-1 bg-primary/10 text-primary border border-primary/20 rounded-md text-xs font-bold uppercase tracking-widest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              aria-label={showThumbnails ? 'Hide Pages' : 'Show Pages'}
            >
              {showThumbnails ? 'Hide' : 'Pages'}
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={progressState.isProcessing}
              className="flex items-center justify-center gap-2 px-4 py-1.5 bg-primary text-primary-foreground rounded-xl text-sm font-bold shadow-sm hover:scale-105 active:scale-95 transition-transform disabled:opacity-50 disabled:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              aria-label="Export"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{progressState.isProcessing ? "Exporting..." : "Export"}</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="text-text-4 hover:text-error transition-colors p-1.5 text-sm font-bold bg-bg rounded-xl border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              title="Close PDF"
              aria-label="Close PDF"
            >
              ✕
            </button>
          </div>
          
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImageUpload} 
            accept="image/*" 
            className="hidden" 
          />

        </div>
        
        {/* Row 4 (mobile only): Export button full-width at bottom */}
        <div className="sm:hidden w-full p-2 bg-surface border-b border-border z-content relative flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={progressState.isProcessing}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-transform disabled:opacity-50 disabled:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            aria-label="Export"
          >
            <Download className="w-5 h-5" aria-hidden="true" />
            <span>{progressState.isProcessing ? "Exporting..." : "Export"}</span>
          </button>
        </div>

        {(activeTool === 'blackout' || hasBlackouts) && (
          <div className="bg-warning/10 border-b border-warning/20 px-3 sm:px-4 py-2 text-xs text-text flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 z-content relative">
            <div className="flex items-start gap-2 min-w-0">
              <span aria-hidden="true" className="shrink-0">⚠️</span>
              <span className="leading-snug">
                {rasterizeRedacted ? (
                  <>
                    <strong>Rasterized Redaction ON:</strong> Redacted pages are converted to opaque PNG images on export (text becomes non-selectable), removing underlying text streams, XObjects, links, bookmarks, attachments, and document metadata on those pages.
                    {!rasterizeAllPages && " Non-redacted pages keep selectable text."}
                  </>
                ) : (
                  <>
                    <strong>Visual Overlay Only:</strong> &quot;Black Out&quot; without rasterization is <strong>not guaranteed cryptographic redaction</strong>. Underlying text in streams, XObjects, images, or metadata may remain recoverable.
                  </>
                )}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-[32px] font-medium">
                <input
                  type="checkbox"
                  checked={rasterizeRedacted}
                  onChange={(e) => setRasterizeRedacted(e.target.checked)}
                  className="rounded border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <span>Rasterize redacted pages</span>
              </label>
              {rasterizeRedacted && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-[32px] text-text-4">
                  <input
                    type="checkbox"
                    checked={rasterizeAllPages}
                    onChange={(e) => setRasterizeAllPages(e.target.checked)}
                    className="rounded border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                  <span>All pages</span>
                </label>
              )}
            </div>
          </div>
        )}

        {/* Main Canvas Area */}
        <div className="flex-1 relative overflow-hidden">
          <AnnotationProperties />
          <EditorCanvas 
            pdfDoc={pdfDoc} 
            pageId={currentPageId} 
            onPrevPage={goToPrevPage}
            onNextPage={goToNextPage}
          />
        </div>
      </div>
      <SignatureModal />
    </div>
  );
}
