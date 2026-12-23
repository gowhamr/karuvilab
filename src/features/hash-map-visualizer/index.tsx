"use client";

import React, { useState, useCallback } from 'react';
import { ToolInput } from '@/components/ui/ToolInput';
import { m, AnimatePresence } from 'framer-motion';
import { Plus, Trash2, Info, ChevronRight, BookOpen } from 'lucide-react';

interface Entry {
  key: string;
  value: string;
  hash: number;
}

const BUCKET_COUNT = 8;

const simpleHash = (s: string) => {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash << 5) - hash + s.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
};

export default function HashMapVisualizer() {
  const [buckets, setBuckets] = useState<Entry[][]>(Array.from({ length: BUCKET_COUNT }, () => []));
  const [keyInput, setKeyInput] = useState('');
  const [valInput, setValInput] = useState('');
  const [lastAction, setLastAction] = useState<{ type: string; key: string; bucket: number; hash: number; timestamp: number } | null>(null);

  const handleInsert = useCallback(() => {
    if (!keyInput) return;
    const hash = simpleHash(keyInput);
    const bucketIdx = hash % BUCKET_COUNT;
    
    setBuckets(prev => {
      const newBuckets = [...prev];
      const bucket = newBuckets[bucketIdx];
      if (!bucket) return prev;
      
      const existingIdx = bucket.findIndex(e => e.key === keyInput);
      if (existingIdx >= 0) {
        newBuckets[bucketIdx] = bucket.map((entry, idx) =>
          idx === existingIdx ? { key: keyInput, value: valInput, hash } : entry
        );
      } else {
        newBuckets[bucketIdx] = [...bucket, { key: keyInput, value: valInput, hash }];
      }
      return newBuckets;
    });

    setLastAction({ type: 'insert', key: keyInput, bucket: bucketIdx, hash, timestamp: Date.now() });
    setKeyInput('');
    setValInput('');
  }, [keyInput, valInput]);

  const handleDelete = useCallback((key: string) => {
    const hash = simpleHash(key);
    const bucketIdx = hash % BUCKET_COUNT;
    
    setBuckets(prev => {
      const newBuckets = [...prev];
      const bucket = newBuckets[bucketIdx];
      if (bucket) {
        newBuckets[bucketIdx] = bucket.filter(e => e.key !== key);
      }
      return newBuckets;
    });
    setLastAction({ type: 'delete', key, bucket: bucketIdx, hash, timestamp: Date.now() });
  }, []);

  return (
    <div className="space-y-8">
      <div className="bg-surface/50 border border-border rounded-3xl p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <ToolInput
            label="Key"
            value={keyInput}
            onChange={setKeyInput}
            placeholder="e.g. username"
          />
          <ToolInput
            label="Value"
            value={valInput}
            onChange={setValInput}
            placeholder="e.g. jdoe123"
          />
          <button
            type="button"
            onClick={handleInsert}
            disabled={!keyInput}
            className="min-h-11 h-12 bg-primary hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed text-primary-foreground font-medium rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-95 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            Insert
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {lastAction && (
          <m.div
            key={`${lastAction.type}-${lastAction.key}-${lastAction.timestamp}`}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 text-sm bg-primary/10 border border-primary/20 text-primary p-4 rounded-2xl"
          >
            <Info className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>
              {lastAction.type === 'insert' ? 'Inserted' : 'Deleted'} 
              <strong> &quot;{lastAction.key}&quot;</strong>. 
              Hash: <code className="bg-primary/20 px-1 rounded tabular-nums">{lastAction.hash}</code> → 
              Bucket: <code className="bg-primary/20 px-1 rounded tabular-nums">{lastAction.bucket}</code> 
              (Hash % {BUCKET_COUNT})
            </span>
          </m.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {buckets.map((bucket, i) => (
          <div 
            key={i} 
            className={`flex flex-col border-2 rounded-2xl min-h-40 transition-colors ${
              lastAction?.bucket === i ? 'border-primary bg-primary/5' : 'border-border bg-surface/30'
            }`}
          >
            <div className="p-3 border-b border-border flex justify-between items-center bg-surface/50 rounded-t-lg">
              <span className="text-xs font-bold text-text-muted uppercase tracking-tight">Bucket <span className="tabular-nums">{i}</span></span>
              <span className="text-xs bg-bg-input text-text-muted px-1.5 py-0.5 rounded-full tabular-nums">{bucket?.length || 0}</span>
            </div>
            <div className="p-2 space-y-2 flex-grow">
              <AnimatePresence>
                {bucket && bucket.length > 0 ? (
                  bucket.map((entry) => (
                    <m.div
                      key={entry.key}
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.8, opacity: 0 }}
                      className="bg-surface border border-border p-2 rounded-xl group relative overflow-hidden"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-primary truncate">{entry.key}</p>
                          <p className="text-sm text-text truncate">{entry.value}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(entry.key)}
                          aria-label={`Remove key ${entry.key}`}
                          className="min-h-11 min-w-11 inline-flex items-center justify-center text-text-muted hover:text-error p-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg transition-opacity"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </m.div>
                  ))
                ) : (
                  <div className="h-full flex items-center justify-center py-8 italic text-xs text-text-muted">
                    Empty
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ))}
      </div>

      <div className="p-6 bg-surface/30 border border-border rounded-3xl">
        <h4 className="text-sm font-semibold text-text-3 mb-3 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-blue" />
          How it works
        </h4>
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-text-4">
          <li className="flex gap-2">
            <ChevronRight className="w-3 h-3 text-blue flex-shrink-0 mt-0.5" />
            <span><strong>Hashing:</strong> The key is passed through a hash function to generate a large integer.</span>
          </li>
          <li className="flex gap-2">
            <ChevronRight className="w-3 h-3 text-blue flex-shrink-0 mt-0.5" />
            <span><strong>Bucketing:</strong> We take <code>hash % bucket_count</code> to find where to store the entry.</span>
          </li>
          <li className="flex gap-2">
            <ChevronRight className="w-3 h-3 text-blue flex-shrink-0 mt-0.5" />
            <span><strong>Collision:</strong> When two keys end up in the same bucket, we use "Separate Chaining" (adding to a list).</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
