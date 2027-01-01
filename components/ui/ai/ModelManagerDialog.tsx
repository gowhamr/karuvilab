"use client";

import React, { useState, useEffect, useRef } from 'react';
import { AI_MODEL_REGISTRY } from '@/src/ai/registry';
import type { ExtendedModelManifest } from '@/src/ai/types';
import { modelManager, StorageMetrics } from '@/src/ai/model-manager';
import { ModelStatusBadge } from './ModelStatusBadge';
import { HardDrive, Trash2, RefreshCw, X, ShieldCheck, Download } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useToast } from '@/components/ui/Toast';
import { useFocusTrap } from '@/src/lib/a11y/useFocusTrap';

export interface ModelManagerDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ModelManagerDialog({ isOpen, onClose }: ModelManagerDialogProps) {
  const [metrics, setMetrics] = useState<StorageMetrics>({ totalModels: 0, totalModelsCount: 0, totalSizeMB: 0, cachedModels: [] });
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<{ [id: string]: number }>({});
  const downloadAbortRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useFocusTrap(dialogRef, isOpen);

  const refreshMetrics = async () => {
    try {
      const data = await modelManager.getStorageMetrics();
      setMetrics(data);
    } catch {
      // Ignored
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshMetrics();
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleEscape);
      return () => {
        window.removeEventListener('keydown', handleEscape);
        downloadAbortRef.current?.abort();
        downloadAbortRef.current = null;
      };
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const models = Object.values(AI_MODEL_REGISTRY);

  const handleDelete = async (id: string, name: string) => {
    try {
      await modelManager.deleteModel(id);
      await refreshMetrics();
      toast(`Deleted "${name}" from offline cache`, 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to delete model', 'error');
    }
  };

  const handleClearAll = async () => {
    try {
      await modelManager.clearAll();
      await refreshMetrics();
      toast('Cleared all cached AI models from local storage', 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to clear models', 'error');
    }
  };

  const handleCancelDownload = () => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
  };

  const handleDownload = async (model: ExtendedModelManifest) => {
    if (model.available === false) return;
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    try {
      setDownloadingId(model.id);
      setDownloadProgress((prev) => ({ ...prev, [model.id]: 0 }));
      
      await modelManager.ensureModelAvailable(
        model,
        (p) => {
          setDownloadProgress((prev) => ({ ...prev, [model.id]: p.percent }));
        },
        controller.signal
      );
      
      await refreshMetrics();
      toast(`"${model.name}" downloaded & ready offline!`, 'success');
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        toast(`Cancelled downloading "${model.name}"`, 'info');
      } else {
        toast(err.message || `Failed to download ${model.name}`, 'error');
      }
    } finally {
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
      }
      setDownloadingId(null);
      setDownloadProgress((prev) => {
        const next = { ...prev };
        delete next[model.id];
        return next;
      });
    }
  };

  return (
    <div className="fixed inset-0 z-modal bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div 
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="AI Model Manager"
        className="bg-surface border border-border rounded-3xl w-full max-w-xl p-6 space-y-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200 outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
              <HardDrive className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text">AI Model Manager</h3>
              <p className="text-xs text-text-muted">Manage in-browser neural network models &amp; IndexedDB storage</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Model Manager"
            className="min-w-11 min-h-11 flex items-center justify-center hover:bg-surface-elevated rounded-xl text-text-muted hover:text-text transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Storage Summary */}
        <div className="flex items-center justify-between gap-3 flex-wrap p-4 bg-surface-elevated/50 border border-border/60 rounded-2xl">
          <div>
            <div className="text-xs text-text-muted font-semibold">Total Model Storage Used</div>
            <div className="text-xl font-black text-accent-text">{metrics.totalSizeMB} MB</div>
          </div>

          {metrics.cachedModels.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="min-h-11 px-3 py-1.5 rounded-xl border border-danger/30 bg-danger/10 hover:bg-danger/20 text-danger-text text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear All Models</span>
            </button>
          )}
        </div>

        {/* Models List */}
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {models.map((model) => {
            const isCached = metrics.cachedModels.some((m) => m.id === model.id);
            const isDownloading = downloadingId === model.id;
            const isUnavailable = model.available === false;
            const progress = downloadProgress[model.id] ?? 0;

            return (
              <div
                key={model.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-surface/80 border border-border/60 rounded-2xl",
                  isUnavailable && "opacity-75"
                )}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-text">{model.name}</span>
                    <span className="text-xs font-mono text-text-muted">v{model.version}</span>
                  </div>
                  <div className="text-xs font-mono text-text-muted">{model.description}</div>
                  {isUnavailable && (
                    <div className="text-xs text-text-muted">Model weights not bundled in this release.</div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <ModelStatusBadge isCached={isCached} sizeMB={model.sizeMB} />
                  {isCached ? (
                    <button
                      type="button"
                      onClick={() => handleDelete(model.id, model.name)}
                      aria-label={`Delete cached ${model.name}`}
                      className="min-w-11 min-h-11 flex items-center justify-center hover:bg-danger/10 hover:text-danger-text rounded-lg text-text-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      title="Delete cached model"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : isDownloading ? (
                    <div className="flex items-center gap-1.5">
                      <div
                        role="progressbar"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Downloading ${model.name}`}
                        className="min-h-11 px-3 py-1.5 rounded-lg text-accent-text bg-primary/10 flex items-center gap-1.5 text-xs font-bold"
                      >
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>{progress > 0 ? `${progress}%` : 'Downloading...'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelDownload}
                        aria-label={`Cancel downloading ${model.name}`}
                        className="min-h-11 px-3 py-1.5 rounded-lg border border-danger/30 bg-danger/10 hover:bg-danger/20 text-danger-text text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : isUnavailable ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="min-h-11 px-3 py-1.5 rounded-lg text-text-muted bg-surface-elevated border border-border text-xs font-bold cursor-not-allowed opacity-70"
                    >
                      Unavailable
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDownload(model)}
                      className={cn(
                        "min-h-11 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                        "hover:bg-primary/10 hover:text-accent-text text-text-muted border border-border/60"
                      )}
                      title="Download and cache model for offline use"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cache</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 flex-wrap border-t border-border/60 pt-4 text-xs font-mono text-text-muted">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
            <span>SHA-256 Verified &bull; 100% Client-Side Storage</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-1.5 rounded-xl bg-primary hov:bg-primary-hover text-white text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
