"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useDataCalcStore } from "@/src/features/data-calculator/store";
import { workerManager } from "@/src/workers/manager";
import { DropZone } from "@/components/ui/DropZone";
import { CopyButton } from "@/components/ui/CopyButton";
import { Fingerprint, LoaderCircle as Loader2, FileText, Type, ShieldCheck, CircleAlert as AlertCircle } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { logger } from "@/src/lib/logger";

import { useShallow } from "zustand/react/shallow";

const ALGOS = ["MD5", "SHA-1", "SHA-256", "SHA-512"];

export function ChecksumTab() {
  const { 
    checksumAlgo, setChecksumAlgo, 
    checksumResult, setChecksumResult,
    checksumProgress, setChecksumProgress,
    isHashing, setIsHashing
  } = useDataCalcStore(useShallow(state => ({
    checksumAlgo: state.checksumAlgo,
    setChecksumAlgo: state.setChecksumAlgo,
    checksumResult: state.checksumResult,
    setChecksumResult: state.setChecksumResult,
    checksumProgress: state.checksumProgress,
    setChecksumProgress: state.setChecksumProgress,
    isHashing: state.isHashing,
    setIsHashing: state.setIsHashing
  })));

  const [textInput, setTextInput] = useState("");
  const [mode, setMode] = useState<'text' | 'file'>('text');
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const calculateHash = useCallback(async (input: string | File) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsHashing(true);
    setChecksumResult(null);
    setChecksumProgress(0);
    setError(null);

    try {
      let result = "";
      if (typeof input === 'string') {
        const res = await workerManager.generateHashes(
          input,
          [checksumAlgo],
          undefined,
          (p) => setChecksumProgress(p.percent),
          controller.signal
        );
        result = res[checksumAlgo] || "";
      } else {
        const buffer = await input.arrayBuffer();
        if (controller.signal.aborted) return;
        result = await workerManager.generateFileHash(
          buffer,
          checksumAlgo,
          undefined,
          (p) => setChecksumProgress(p.percent),
          controller.signal
        );
      }
      if (!controller.signal.aborted) {
        setChecksumResult(result);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      logger.error('Checksum generation failed', err);
      setError(err.message || "Failed to calculate checksum");
    } finally {
      if (!controller.signal.aborted) {
        setIsHashing(false);
        setChecksumProgress(100);
      }
    }
  }, [checksumAlgo, setIsHashing, setChecksumResult, setChecksumProgress]);

  return (
    <div className="space-y-8">
      <div className="bg-surface border border-border p-8 rounded-4xl shadow-sm space-y-8">
        <div className="flex flex-col sm:flex-row gap-6 justify-between items-start sm:items-center">
          <div className="flex gap-1 p-1 bg-bg border border-border rounded-2xl" role="group" aria-label="Checksum input type">
            <button
              type="button"
              onClick={() => setMode('text')}
              aria-pressed={mode === 'text'}
              className={cn(
                "min-h-11 flex items-center gap-2 px-4 py-2 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                mode === 'text' ? "bg-surface text-blue shadow-sm" : "text-text-4 hover:text-text-2"
              )}
            >
              <Type className="w-3.5 h-3.5" aria-hidden="true" />
              Text
            </button>
            <button
              type="button"
              onClick={() => setMode('file')}
              aria-pressed={mode === 'file'}
              className={cn(
                "min-h-11 flex items-center gap-2 px-4 py-2 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                mode === 'file' ? "bg-surface text-blue shadow-sm" : "text-text-4 hover:text-text-2"
              )}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              File
            </button>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Hash algorithm">
            {ALGOS.map((algo) => (
              <button
                key={algo}
                type="button"
                onClick={() => setChecksumAlgo(algo)}
                aria-pressed={checksumAlgo === algo}
                className={cn(
                  "min-h-11 px-3 py-1.5 rounded-xl text-tiny font-bold uppercase tracking-widest-sm border transition-all outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                  checksumAlgo === algo 
                    ? "bg-blue border-blue text-white shadow-md shadow-blue/10" 
                    : "bg-bg border-border text-text-3 hover:border-blue hover:text-blue"
                )}
              >
                {algo}
              </button>
            ))}
          </div>
        </div>

        {mode === 'text' ? (
          <div className="space-y-4">
            <textarea
              aria-label="Text input for checksum generation"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Paste text here to generate checksum..."
              className="w-full h-40 px-6 py-4 bg-bg border border-border rounded-2xl focus-visible:ring-2 focus-visible:ring-border-focus outline-none transition-all font-mono text-sm resize-none"
            />
            <button
              type="button"
              disabled={!textInput || isHashing}
              onClick={() => calculateHash(textInput)}
              className="min-h-11 w-full py-4 bg-blue text-white rounded-2xl text-tiny font-bold uppercase tracking-widest-sm shadow-md shadow-blue/10 hover:bg-primary-hover transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-3 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              {isHashing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="w-4 h-4" aria-hidden="true" />}
              Generate {checksumAlgo}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <DropZone
              onFilesSelected={(files) => {
                const f = files instanceof FileList ? files[0] : files[0];
                if (f) calculateHash(f);
              }}
              accept="*"
              description={`Drop a file here to compute its ${checksumAlgo} checksum locally.`}
            />
          </div>
        )}

        {isHashing && (
          <div className="space-y-3" aria-live="polite">
            <div className="flex justify-between items-center text-tiny font-bold uppercase tracking-widest-sm text-text-4">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3 h-3 animate-spin text-blue" aria-hidden="true" />
                Computing Hash...
              </span>
              <span className="tabular-nums">{Math.round(checksumProgress)}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={Math.round(checksumProgress)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-full bg-bg rounded-full overflow-hidden border border-border"
            >
              <div 
                className="h-full w-full bg-blue origin-left transition-transform duration-300"
                style={{ transform: `scaleX(${Math.min(Math.max(checksumProgress, 0), 100) / 100})` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="p-4 bg-error/5 border border-error/20 rounded-2xl flex items-center gap-3 text-error">
            <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
            <p className="text-xs font-bold">{error}</p>
          </div>
        )}

        {checksumResult && !isHashing && (
          <div className="space-y-4" aria-live="polite">
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-tiny font-bold uppercase tracking-widest-sm text-text-4 flex items-center gap-2">
                  <Fingerprint className="w-3 h-3" aria-hidden="true" />
                  {checksumAlgo} Hash
                </span>
              </div>
              <div className="relative group">
                <div className="w-full px-6 py-4 bg-blue/5 border border-blue/20 rounded-2xl font-mono text-sm break-all pr-14 text-text">
                  {checksumResult}
                </div>
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <CopyButton text={checksumResult} />
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-2 text-xs text-text-3 font-medium bg-bg/50 p-3 rounded-xl border border-border/50">
              <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
              <span>Computation completed entirely in your browser. Your data was never uploaded.</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-8 bg-surface border border-border rounded-4xl space-y-4">
        <h3 className="text-tiny font-bold uppercase tracking-widest-sm text-text flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-text-4" aria-hidden="true" />
          Technical Information
        </h3>
        <p className="text-xs text-text-3 leading-relaxed">
          The Checksum Generator uses the <strong>Web Crypto API</strong> for industry-standard hashing algorithms. For large files, it utilizes a <strong>Web Worker</strong> to process data in the background, ensuring the user interface remains responsive. This tool is perfect for verifying file integrity after downloads or comparing document versions.
        </p>
      </div>
    </div>
  );
}

function Settings2(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 7h-9" />
      <path d="M14 17H5" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </svg>
  );
}
