"use client";

import React, { useState } from 'react';
import { useImageCompressStore } from '../store';
import { EmptyState } from '@/components/ui/EmptyState';
import { ImageQueue } from './ImageQueue';
import { AdvancedSettings } from './AdvancedSettings';
import { Loader2, Download, Trash2, Zap, AlertTriangle, Image as ImageIcon } from 'lucide-react';
import { getDeviceCapabilities, isLargeBatch } from '@/src/utils';
import { useToast } from '@/components/ui/Toast';

export const BatchMode: React.FC = () => {
  const items = useImageCompressStore(state => state.items);
  const addFiles = useImageCompressStore(state => state.addFiles);
  const clearFiles = useImageCompressStore(state => state.clearFiles);
  const compressAll = useImageCompressStore(state => state.compressAll);
  const downloadBatch = useImageCompressStore(state => state.downloadBatch);
  const isProcessing = useImageCompressStore(state => state.isProcessing);
  const zipProgress = useImageCompressStore(state => state.zipProgress);
  const [dragState, setDragState] = useState<'idle' | 'hover' | 'over' | 'rejected'>('idle');
  const { toast } = useToast();

  const handleFiles = React.useCallback((files: File[]) => {
    const validFiles = files.filter(f => f.size <= 25 * 1024 * 1024);
    if (validFiles.length < files.length) {
      toast("Some files were skipped. Maximum size is 25MB.", "error");
    }
    if (validFiles.length > 0) {
      addFiles(validFiles);
    }
    setDragState('idle');
  }, [addFiles, toast]);

  const { isMobile } = getDeviceCapabilities();
  const showLargeBatchWarning = React.useMemo(() => 
    isMobile && isLargeBatch(items.map(i => i.file), 50)
  , [isMobile, items]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-8 space-y-6">
        <EmptyState
          toolId="imageCompressor"
          icon={ImageIcon}
          headline="Drop images here"
          toolType="batch"
          onDrop={handleFiles}
          dragState={dragState}
          onDragOver={() => setDragState('over')}
          onDragLeave={() => setDragState('idle')}
          formats={['PNG', 'JPG', 'WebP', 'AVIF']}
          maxFiles="100 images"
          maxSize="25MB per file"
          outcomeText="Result: Download optimized images as ZIP"
          sampleCTA={{ label: "Try Batch Sample" }}
        />

        {showLargeBatchWarning && (
          <div role="status" className="p-4 bg-warning/10 border border-warning/20 rounded-2xl flex items-center gap-3 text-warning">
            <AlertTriangle size={18} aria-hidden="true" />
            <p className="text-xs font-bold uppercase tracking-widest">Large batch detected. Mobile devices may throttle processing.</p>
          </div>
        )}

        <ImageQueue />
      </div>

      <div className="lg:col-span-4 space-y-6">
        <div className="sticky top-6 space-y-6">
          <div className="p-6 bg-surface border border-border rounded-4xl space-y-6">
            <div className="space-y-2">
              <h3 className="text-sm font-black uppercase tracking-widest">Global Settings</h3>
              <p className="text-xs font-bold text-text-3 uppercase tracking-widest">Apply to all queued images</p>
            </div>

            <AdvancedSettings />

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={compressAll}
                disabled={items.length === 0 || isProcessing}
                className="w-full min-h-11 py-4 bg-primary text-primary-foreground font-black uppercase tracking-widest rounded-2xl hover:scale-102 active:scale-98 transition-transform shadow-lg disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
               aria-label="Compress all images">
                {isProcessing && zipProgress === 0 ? (
                  <>
                    <Loader2 className="animate-spin" size={18} aria-hidden="true" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Zap size={18} aria-hidden="true" />
                    Compress All
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={downloadBatch}
                  disabled={!items.some(i => i.status === 'completed') || isProcessing}
                  className="min-h-11 py-3 bg-surface border border-border text-text-2 font-bold text-xs uppercase tracking-widest rounded-xl hover:border-primary hover:text-primary transition-colors disabled:opacity-50 flex items-center justify-center gap-2 relative overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  {zipProgress > 0 && (
                    <div 
                      className="absolute inset-0 bg-primary/10 origin-left transition-transform duration-300" 
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, zipProgress / 100))})` }}
                    />
                  )}
                  <Download size={14} className="relative z-content" aria-hidden="true" />
                  <span className="relative z-content tabular-nums">{zipProgress > 0 ? `${zipProgress}%` : 'ZIP All'}</span>
                </button>

                <button
                  type="button"
                  onClick={clearFiles}
                  disabled={items.length === 0 || isProcessing}
                  className="min-h-11 py-3 bg-surface border border-border text-error font-bold text-xs uppercase tracking-widest rounded-xl hover:border-error transition-colors disabled:opacity-50 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Clear
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
