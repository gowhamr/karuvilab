"use client";

import React, { memo } from 'react';
import { useImageCompressStore } from '../store';
import { formatSize, getReduction, getCompressedFilename } from '../utils';
import { X, CheckCircle2, AlertCircle, Download, RefreshCw, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';

const ImageQueueItemComponent = memo(({ item, removeFile, compressItem, reprocessItem }: {
  item: any;
  removeFile: (id: string) => void;
  compressItem: (id: string) => void;
  reprocessItem: (id: string) => void;
}) => {
  return (
    <m.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="group bg-surface border border-border p-4 rounded-2xl flex items-center gap-4 relative overflow-hidden"
    >
      {/* Progress Bar Background */}
      {item.status === 'processing' && (
        <div 
          className="absolute inset-0 bg-primary/5 origin-left transition-transform duration-300"
          style={{ transform: `scaleX(${Math.max(0, Math.min(1, item.progress / 100))})` }}
        />
      )}

      {/* Thumbnail */}
      <div className="w-14 h-14 rounded-xl overflow-hidden bg-bg border border-border shrink-0 relative z-content flex items-center justify-center text-text-4">
        {item.previewUrl ? (
          <img src={item.previewUrl} alt={`Preview of ${item.file.name}`} className="w-full h-full object-cover" />
        ) : (
          <ImageIcon size={24} aria-hidden="true" />
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0 relative z-content">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-black uppercase truncate pr-4">{item.file.name}</span>
          <button
            type="button"
            onClick={() => removeFile(item.id)}
            aria-label="Remove from queue"
            className="min-h-11 min-w-11 inline-flex items-center justify-center text-text-4 hover:text-error transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-tiny font-bold text-text-4 uppercase tabular-nums">
          <span>{formatSize(item.originalSize)}</span>
          {item.compressedSize && (
            <>
              <span className="text-text-2">→</span>
              <span className="text-primary">{formatSize(item.compressedSize)}</span>
              <span 
                aria-live="polite" 
                aria-atomic="true"
                className="bg-success/10 text-success px-1.5 py-0.5 rounded-md"
              >
                -{getReduction(item.originalSize, item.compressedSize)}
              </span>
            </>
          )}
        </div>

        {/* Status Indicator */}
        <div className="mt-2">
          {item.status === 'processing' && (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1 bg-bg rounded-full overflow-hidden">
                <div className="h-full bg-primary origin-left transition-transform duration-300" style={{ transform: `scaleX(${Math.max(0, Math.min(1, item.progress / 100))})` }} />
              </div>
              <span className="text-micro font-black text-primary tabular-nums">{item.progress}%</span>
            </div>
          )}
          {item.status === 'completed' && (
            <div className="flex items-center gap-1 text-success text-micro font-black uppercase">
              <CheckCircle2 size={10} aria-hidden="true" />
              Ready
            </div>
          )}
          {item.status === 'error' && (
            <div role="alert" className="flex items-center gap-1 text-error text-micro font-black uppercase">
              <AlertCircle size={10} aria-hidden="true" />
              Failed
            </div>
          )}
        </div>
      </div>

      {/* Action */}
      <div className="relative z-content flex items-center gap-2">
        {item.status === 'completed' ? (
          <>
            <button
              type="button"
              onClick={() => reprocessItem(item.id)}
              aria-label="Reprocess image"
              title="Use output as new input"
              className="w-11 h-11 rounded-xl bg-surface border border-border text-text flex items-center justify-center hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
            <a 
              href={item.compressedUrl!} 
              download={getCompressedFilename(item.file.name, item.settings.format)}
              aria-label="Download individual image"
              className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-primary-foreground transition-colors shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Download size={16} aria-hidden="true" />
            </a>
          </>
        ) : (
          <button
            type="button"
            onClick={() => compressItem(item.id)}
            disabled={item.status === 'processing'}
            aria-label="Compress image"
            className="w-11 h-11 rounded-xl bg-surface border border-border text-text-3 flex items-center justify-center hover:border-primary hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <RefreshCw size={16} className={item.status === 'processing' ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        )}
      </div>
    </m.div>
  );
});

export const ImageQueue: React.FC = () => {
  const items = useImageCompressStore(state => state.items);
  const removeFile = useImageCompressStore(state => state.removeFile);
  const compressItem = useImageCompressStore(state => state.compressItem);
  const reprocessItem = useImageCompressStore(state => state.reprocessItem);

  if (items.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-text-4 tabular-nums">
          Queue • {items.length} Images
        </h2>
      </div>

      <div className="grid gap-3">
        <AnimatePresence mode="popLayout">
          {items.map((item) => (
            <ImageQueueItemComponent 
              key={item.id} 
              item={item} 
              removeFile={removeFile} 
              compressItem={compressItem}
              reprocessItem={reprocessItem}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
