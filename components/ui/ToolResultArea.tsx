"use client";

import React from "react";
import { CopyButton } from "./CopyButton";
import { useToast } from "./Toast";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { cn } from "@/src/lib/utils";

interface ToolResultAreaProps {
  label: string;
  value: string;
  onClear?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  downloadFilename?: string | undefined;
  downloadMimeType?: string | undefined;
  error?: string | undefined;
  language?: string | undefined;
  className?: string | undefined;
  contentClassName?: string | undefined;
}

export function ToolResultArea({ 
  label, 
  value, 
  onClear, 
  onDownload,
  downloadFilename,
  downloadMimeType,
  error,
  language,
  className,
  contentClassName
}: ToolResultAreaProps) {
  const { toast } = useToast();
  const { createUrl, revokeUrl } = useObjectUrlManager();

  const handleDownload = () => {
    if (!value) return;
    if (onDownload) {
      onDownload();
      return;
    }
    const blob = new Blob([value], { type: downloadMimeType || "text/plain" });
    const url = createUrl(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadFilename || `result-${Date.now()}.txt`;
    a.click();
    revokeUrl(url);
    toast("Download started");
  };

  return (
    <div className={cn("space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300 flex flex-col h-full min-w-0", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="text-sm font-semibold text-text-2 flex flex-wrap items-center gap-2 min-w-0">
          <span>{label}</span>
          {language && <span className="px-2 py-0.5 bg-primary/10 text-accent-text text-[13px] font-medium rounded-md">{language}</span>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-danger transition-colors rounded-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              title="Clear"
              aria-label={`Clear ${label}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
          {(onDownload || (downloadFilename && value)) && (
            <button
              type="button"
              onClick={handleDownload}
              className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-accent-text transition-colors rounded-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              title="Download"
              aria-label={`Download ${label}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </button>
          )}
          <CopyButton text={value} aria-label={`Copy ${label}`} />
        </div>
      </div>

      {error ? (
        <div 
          role="alert"
          aria-live="assertive"
          className="w-full px-4 py-3 bg-error/5 border border-error/20 rounded-xl text-error text-sm font-medium"
        >
          {error}
        </div>
      ) : (
        <div className="relative group flex-1 flex flex-col">
          <div 
            aria-live="polite"
            role="region"
            aria-label={`${label} result`}
            tabIndex={0}
            className={cn("w-full flex-1 min-h-30 px-4 py-4 bg-bg border border-border rounded-xl font-mono text-sm text-text break-all whitespace-pre-wrap leading-relaxed ring-offset-bg focus-within:ring-2 focus-within:ring-blue/10 outline-none focus:border-blue overflow-auto", contentClassName)}
          >
            {value || <span className="text-text-4 italic" aria-hidden="true">Result will appear here...</span>}
            {!value && <span className="sr-only">Result will appear here.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
