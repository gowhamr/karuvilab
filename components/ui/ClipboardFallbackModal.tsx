'use client';

import React, { useEffect, useRef } from 'react';
import { X, Copy } from 'lucide-react';
import { useFocusTrap } from '@/src/lib/a11y/useFocusTrap';

interface ClipboardFallbackModalProps {
  isOpen: boolean;
  text: string;
  title?: string;
  onClose: () => void;
}

export function ClipboardFallbackModal({
  isOpen,
  text,
  title = 'Copy Text',
  onClose,
}: ClipboardFallbackModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useFocusTrap(modalRef, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
      }
    }, 30);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-modal-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-modal w-full max-w-md px-4"
      >
        <div className="bg-surface border border-border rounded-3xl shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-border/60">
            <div className="flex items-center gap-2.5">
              <Copy className="w-4 h-4 text-blue" aria-hidden="true" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-text">{title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close copy dialog"
              className="min-h-11 min-w-11 flex items-center justify-center rounded-xl text-text-2 hov:text-text hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-xs text-text-muted leading-relaxed">
              Clipboard access is restricted in this browser context. Select and copy the text below manually:
            </p>
            <textarea
              ref={textareaRef}
              readOnly
              value={text}
              rows={Math.min(8, Math.max(3, text.split('\n').length))}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Copyable text"
              className="w-full p-3 bg-bg border border-border-strong rounded-xl text-xs font-mono text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (textareaRef.current) {
                    textareaRef.current.focus();
                    textareaRef.current.select();
                  }
                }}
                className="min-h-11 px-4 py-2 rounded-xl bg-surface-elevated border border-border-strong text-[13px] font-medium text-text hov:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white text-[13px] font-medium hov:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
