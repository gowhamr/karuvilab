"use client";

import React, { useState } from 'react';
import { useImageCompressStore } from '../store';
import { EmptyState } from '@/components/ui/EmptyState';
import { AdvancedSettings } from './AdvancedSettings';
import { ComparisonView } from './ComparisonView';
import { Loader2, AlertCircle, RefreshCw, Zap, Image as ImageIcon } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { logger } from '@/src/lib/logger';

export const SingleMode: React.FC = () => {
  const items = useImageCompressStore(state => state.items);
  const addFiles = useImageCompressStore(state => state.addFiles);
  const compressItem = useImageCompressStore(state => state.compressItem);
  const clearFiles = useImageCompressStore(state => state.clearFiles);
  const [dragState, setDragState] = useState<'idle' | 'hover' | 'over' | 'rejected'>('idle');

  const activeItem = React.useMemo(() => 
    items && items.length > 0 ? items[0] : undefined
  , [items]);

  const { toast } = useToast();

  const handleFiles = React.useCallback((files: File[]) => {
    try {
      const validFiles = files.filter(f => f.size <= 25 * 1024 * 1024);
      if (validFiles.length < files.length) {
        toast("Some files were skipped. Maximum size is 25MB.", "error");
      }
      if (validFiles.length > 0) {
        if (addFiles) addFiles(validFiles);
      }
      setDragState('idle');
    } catch (err) {
      logger.error("Failed to add files", { toolId: "image-compress", error: err });
      setDragState('rejected');
    }
  }, [addFiles, toast]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Primary Display Area */}
      <div className="lg:col-span-8 space-y-6">
        {!activeItem ? (
          <EmptyState
            toolId="imageCompressor"
            icon={ImageIcon}
            headline="Drop images here"
            toolType="file"
            onDrop={handleFiles}
            dragState={dragState}
            onDragOver={() => setDragState('over')}
            onDragLeave={() => setDragState('idle')}
            formats={['PNG', 'JPG', 'WebP', 'AVIF']}
            maxSize="50MB"
            outcomeText="Result: Download optimized images"
            sampleCTA={{ label: "Try Sample Image" }}
          />
        ) : (
          <div className="space-y-6">
            <ComparisonView item={activeItem} />
            
            {activeItem.status === 'error' && (
              <div role="alert" className="p-6 bg-error/5 border border-error/10 rounded-4xl flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-error/10 flex items-center justify-center text-error shrink-0">
                  <AlertCircle size={24} aria-hidden="true" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-widest text-error mb-1">Compression Failed</h4>
                  <p className="text-xs font-bold text-error/80 uppercase leading-relaxed">{activeItem.error}</p>
                </div>
                <button
                  type="button"
                  aria-label="Retry compression"
                  onClick={() => compressItem(activeItem.id)}
                  className="ml-auto min-h-11 min-w-11 inline-flex items-center justify-center p-3 bg-error text-white rounded-xl hover:scale-105 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <RefreshCw size={18} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Settings Panel */}
      <div className="lg:col-span-4 space-y-6">
        <div className="sticky top-6 space-y-6">
          <div className="p-6 bg-surface border border-border rounded-4xl space-y-6">
            <div className="space-y-2">
              <h3 className="text-sm font-black uppercase tracking-widest">Settings</h3>
              <p className="text-xs font-bold text-text-3 uppercase tracking-widest">Adjust output quality and format</p>
            </div>
            
            <AdvancedSettings itemId={activeItem ? activeItem.id : undefined} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={clearFiles}
                className="w-full min-h-11 py-4 bg-surface border border-border text-error font-bold uppercase tracking-widest rounded-2xl hover:border-error/50 hover:bg-error/5 active:scale-98 transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Clear Image
              </button>

              <button
                type="button"
                onClick={() => activeItem && compressItem(activeItem.id)}
                disabled={!activeItem || activeItem.status === 'processing'}
                className="w-full min-h-11 py-4 bg-primary text-primary-foreground font-black uppercase tracking-widest rounded-2xl hover:scale-102 active:scale-98 transition-transform shadow-lg disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {activeItem?.status === 'processing' ? (
                  <>
                    <Loader2 className="animate-spin" size={18} aria-hidden="true" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Zap size={18} aria-hidden="true" />
                    Compress Now
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
