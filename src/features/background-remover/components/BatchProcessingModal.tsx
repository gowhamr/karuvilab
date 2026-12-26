"use client";
import { blobManager } from "@/src/lib/blob-manager";

import React, { useState, useRef, useEffect } from "react";
import { BatchItem } from "../types";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { 
  Layers, Play, X, RefreshCw, Trash2, Download, 
  CheckCircle, AlertCircle, Image as ImageIcon 
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { safeImageProcess } from "@/src/features/image-compressor/utils/safe-process";
import { formatError } from "@/src/lib/formatError";

export interface BatchProcessingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialFiles?: File[];
}

export function BatchProcessingModal({ isOpen, onClose, initialFiles = [] }: BatchProcessingModalProps) {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();
  const [items, setItems] = useState<BatchItem[]>(() => {
    return initialFiles.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      file,
      originalUrl: createUrl(file),
      status: 'idle',
      progress: 0
    }));
  });

  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [selectedEngine, setSelectedEngine] = useState<'canvas' | 'u2netp'>('u2netp');
  const abortRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current = true;
      abortControllerRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const handleClose = () => {
    abortRef.current = true;
    abortControllerRef.current?.abort();
    onClose();
  };

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
    const newItems: BatchItem[] = files.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      file,
      originalUrl: createUrl(file),
      status: 'idle',
      progress: 0
    }));
    setItems(prev => [...prev, ...newItems]);
  };

  const handleRemoveItem = (id: string) => {
    setItems(prev => {
      const item = prev.find(i => i.id === id);
      if (item) revokeUrl(item.originalUrl);
      return prev.filter(i => i.id !== id);
    });
  };

  const processSingleItem = async (item: BatchItem): Promise<void> => {
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: 'processing', progress: 10 } : i));

    try {
      if (selectedEngine === 'canvas') {
        const res = await safeImageProcess(async () => {
          const buffer = await item.file.arrayBuffer();
          const bytes = await workerManager.removeBackground(buffer, '#ffffff', 40);
          return new Blob([bytes as unknown as BlobPart], { type: 'image/png' });
        }, 'batch-bg-remover');

        if (res.success) {
          setItems(prev => prev.map(i => i.id === item.id ? {
            ...i,
            status: 'done',
            progress: 100,
            resultTransparentBlob: res.data
          } : i));
        } else {
          throw new Error(res.error || 'Canvas processing failed');
        }
      } else {
        // U2-NetP AI (worker-backed with AbortSignal propagation)
        const { ai } = await import('@/src/ai/sdk');
        const controller = abortControllerRef.current ?? new AbortController();
        abortControllerRef.current = controller;
        const { blob, inferenceTimeMs } = await ai.removeBackground(item.file, {
          modelId: 'u2netp-mobile',
          abortSignal: controller.signal,
          onProgress: (p) => {
            setItems(prev => prev.map(i => i.id === item.id ? {
              ...i,
              progress: Math.round(p.percent)
            } : i));
          }
        });

        setItems(prev => prev.map(i => i.id === item.id ? {
          ...i,
          status: 'done',
          progress: 100,
          resultTransparentBlob: blob,
          inferenceTimeMs
        } : i));
      }
    } catch (err: unknown) {
      setItems(prev => prev.map(i => i.id === item.id ? {
        ...i,
        status: 'error',
        error: formatError(err)
      } : i));
    }
  };

  const handleStartBatch = async () => {
    setIsProcessingAll(true);
    abortRef.current = false;
    abortControllerRef.current?.abort();
    abortControllerRef.current = new AbortController();

    const pending = items.filter(i => i.status !== 'done');
    for (const item of pending) {
      if (abortRef.current) break;
      await processSingleItem(item);
    }

    abortControllerRef.current = null;
    setIsProcessingAll(false);
    toast('Batch processing complete!', 'success');
  };

  const handleDownloadZip = async () => {
    const completed = items.filter(i => i.status === 'done' && i.resultTransparentBlob);
    if (completed.length === 0) {
      toast('No completed images to download', 'info');
      return;
    }

    try {
      const zipData: Record<string, Uint8Array> = {};
      const transferables: ArrayBuffer[] = [];

      for (const item of completed) {
        const buffer = await item.resultTransparentBlob!.arrayBuffer();
        const baseName = item.file.name.replace(/\.[^/.]+$/, "");
        zipData[`${baseName}-no-bg.png`] = new Uint8Array(buffer);
        transferables.push(buffer);
      }

      const zipped = await workerOrchestrator.dispatch<Uint8Array>(
        'createZip',
        [zipData, { level: 6 }],
        transferables,
        undefined,
        abortControllerRef.current?.signal,
        false,
        0
      );
      const zipBuffer = zipped.slice().buffer as ArrayBuffer;
      const zipBlob = new Blob([zipBuffer], { type: 'application/zip' });
      blobManager.download(zipBlob, `karuvilab-batch-bg-removed-${Date.now()}.zip`);
      toast(`Downloaded ${completed.length} images in ZIP archive`, 'success');
    } catch {
      toast('Failed to create ZIP file', 'error');
    }
  };

  const completedCount = items.filter(i => i.status === 'done').length;

  return (
    <div className="fixed inset-0 z-modal bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-border/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue/10 border border-blue/20 flex items-center justify-center text-blue">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text">Batch Background Removal</h3>
              <p className="text-xs text-text-muted">Process multiple images locally with automated batch queuing</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close batch modal"
            className="min-h-11 min-w-11 flex items-center justify-center hover:bg-surface-elevated rounded-xl text-text-muted hover:text-text transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Toolbar Controls */}
        <div className="p-4 bg-surface-elevated/40 border-b border-border/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label htmlFor="batch-bg-engine" className="text-xs font-bold text-text-muted">Engine:</label>
            <select
              id="batch-bg-engine"
              value={selectedEngine}
              onChange={(e) => setSelectedEngine(e.target.value as 'canvas' | 'u2netp')}
              disabled={isProcessingAll}
              className="min-h-11 bg-surface border border-border rounded-xl px-3 py-1.5 text-xs font-bold text-text cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            >
              <option value="u2netp">U²-NetP Mobile AI (4.4 MB • High Accuracy)</option>
              <option value="canvas">Instant Canvas (0 MB • Solid Backgrounds)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="min-h-11 inline-flex items-center px-3.5 py-1.5 bg-surface border border-border hover:bg-surface-elevated text-text text-xs font-bold rounded-xl transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-border-focus">
              <span>+ Add Images</span>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleAddFiles}
                className="hidden"
              />
            </label>

            {completedCount > 0 && (
              <button
                type="button"
                onClick={handleDownloadZip}
                className="min-h-11 px-3.5 py-1.5 bg-success hover:opacity-90 text-white text-xs font-bold rounded-xl transition-opacity shadow-sm flex items-center gap-1.5 cursor-pointer tabular-nums focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download ZIP ({completedCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Batch Queue Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="h-48 border-2 border-dashed border-border rounded-2xl flex flex-col items-center justify-center text-text-muted p-4 text-center">
              <ImageIcon className="w-8 h-8 mb-2 opacity-50 text-blue" aria-hidden="true" />
              <p className="text-sm font-bold text-text">No Images in Batch Queue</p>
              <p className="text-xs text-text-muted mt-1">Click &quot;+ Add Images&quot; above to select files for batch background removal.</p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-surface/80 border border-border/70 rounded-2xl flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl border border-border overflow-hidden bg-bg/50 shrink-0 flex items-center justify-center">
                    <img src={item.originalUrl} alt={item.file.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-text truncate max-w-[200px] sm:max-w-xs">{item.file.name}</p>
                    <p className="text-xs font-mono text-text-muted tabular-nums">{(item.file.size / 1024).toFixed(1)} KB</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Status indicator */}
                  {item.status === 'idle' && (
                    <span className="text-xs font-mono text-text-muted px-2 py-0.5 rounded-md bg-surface-elevated border border-border">Queued</span>
                  )}
                  {item.status === 'processing' && (
                    <div className="flex items-center gap-1.5 text-blue text-xs font-bold tabular-nums">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>{item.progress}%</span>
                    </div>
                  )}
                  {item.status === 'done' && (
                    <div className="flex items-center gap-1.5 text-success text-xs font-bold tabular-nums">
                      <CheckCircle className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline font-mono">{item.inferenceTimeMs ? `${item.inferenceTimeMs}ms` : 'Ready'}</span>
                    </div>
                  )}
                  {item.status === 'error' && (
                    <div className="flex items-center gap-1 text-error text-xs font-bold" title={item.error}>
                      <AlertCircle className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Failed</span>
                    </div>
                  )}

                  {/* Actions */}
                  {item.status === 'error' && (
                    <button
                      type="button"
                      onClick={() => processSingleItem(item)}
                      aria-label={`Retry ${item.file.name}`}
                      className="min-h-11 min-w-11 flex items-center justify-center rounded-lg border border-border text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                      title="Retry"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveItem(item.id)}
                    disabled={item.status === 'processing'}
                    aria-label={`Remove ${item.file.name}`}
                    className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border/80 flex items-center justify-between bg-surface-elevated/30">
          <span aria-live="polite" className="text-xs font-mono text-text-muted tabular-nums">
            {completedCount} of {items.length} completed
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-11 px-4 py-2 rounded-xl border border-border text-xs font-bold text-text-muted hover:text-text transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleStartBatch}
              disabled={isProcessingAll || items.length === 0}
              className="min-h-11 px-5 py-2 rounded-xl bg-blue hover:bg-blue-dark text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            >
              {isProcessingAll ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Processing Queue...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                  <span>Start Batch</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
