"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { workerManager } from "@/src/workers/manager";
import { TaskProgress } from "@/src/workers/types";
import { DropZone } from "@/components/ui/DropZone";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { logger } from "@/src/lib/logger";
import {
  Hash,
  FileCode,
  Terminal,
  Trash2,
  ShieldCheck,
  Lock,
  Zap,
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { cn } from "@/src/lib/utils";

const ALGOS = ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512", "SHA3-256", "SHA3-512", "BLAKE3"];

interface HashResult {
  algo: string;
  value: string;
  error?: string;
  loading?: boolean;
}

export default function HashGeneratorClient() {
  const [mode, setMode] = useState<"text" | "file">("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [hmacKey, setHmacKey] = useState("");
  const [expectedHash, setExpectedHash] = useState("");
  const [useHmac, setHmac] = useState(false);
  const [selectedAlgos, setSelectedAlgos] = useState<string[]>(["SHA-256"]);
  const [encoding, setEncoding] = useState<'hex' | 'base64'>('hex');
  const [results, setHashes] = useState<Record<string, HashResult>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<TaskProgress | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { toast } = useToast();

  const toggleAlgo = (algo: string) => {
    setSelectedAlgos(prev => 
      prev.includes(algo) ? prev.filter(a => a !== algo) : [...prev, algo]
    );
  };

  const generateHashes = useCallback(async () => {
    if ((mode === "text" && !text) || (mode === "file" && !file) || selectedAlgos.length === 0) {
      abortControllerRef.current?.abort();
      setHashes({});
      return;
    }

    if (useHmac && !hmacKey) {
      abortControllerRef.current?.abort();
      setHashes({});
      return;
    }

    if (mode === "text" && text.length > 5 * 1024 * 1024) {
      toast("Text input is too large. Maximum size is 5MB.", "error");
      return;
    }

    if (abortControllerRef.current) abortControllerRef.current.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setProgress({ percent: 0, message: "Initializing..." });

    const newResults: Record<string, HashResult> = {};
    selectedAlgos.forEach(a => {
      newResults[a] = { algo: a, value: "", loading: true };
    });
    setHashes(newResults);

    try {
      if (mode === "text") {
        if (useHmac) {
          await Promise.all(selectedAlgos.map(async (algo) => {
            if (algo === "MD5") {
              if (!controller.signal.aborted) {
                setHashes(prev => ({ ...prev, [algo]: { algo, value: "", error: "MD5 HMAC not supported" } }));
              }
              return;
            }
            try {
              const res = await workerManager.generateHmac(text, hmacKey, algo, encoding, undefined, controller.signal);
              if (!controller.signal.aborted) {
                setHashes(prev => ({ ...prev, [algo]: { algo, value: res } }));
              }
            } catch (e: unknown) {
              const msg = e instanceof Error ? e.message : "HMAC generation failed";
              if (!controller.signal.aborted && msg !== "Task cancelled") {
                setHashes(prev => ({ ...prev, [algo]: { algo, value: "", error: msg } }));
              }
            }
          }));
        } else {
          const res = await workerManager.generateHashes(text, selectedAlgos, encoding, (p) => setProgress(p), controller.signal);
          if (!controller.signal.aborted) {
            const final: Record<string, HashResult> = {};
            Object.entries(res).forEach(([algo, value]) => {
              final[algo] = { algo, value };
            });
            setHashes(final);
          }
        }
      } else if (mode === "file" && file) {
        await Promise.all(selectedAlgos.map(async (algo) => {
          let value = "";
          try {
            if (useHmac) {
              if (algo === "MD5") {
                if (!controller.signal.aborted) {
                  setHashes(prev => ({ ...prev, [algo]: { algo, value: "", error: "MD5 HMAC not supported" } }));
                }
                return;
              }
              value = await workerManager.generateFileHmac(file, hmacKey, algo, encoding, (p) => setProgress(p), controller.signal);
            } else {
              value = await workerManager.generateFileHash(file, algo, encoding, (p) => setProgress(p), controller.signal);
            }
            if (!controller.signal.aborted) {
              setHashes(prev => ({ ...prev, [algo]: { algo, value } }));
            }
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "File hash failed";
            if (!controller.signal.aborted && msg !== "Task cancelled") {
              setHashes(prev => ({ ...prev, [algo]: { algo, value: "", error: msg } }));
            }
          }
        }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg !== "Task cancelled") {
        logger.error("Hash generation failed", { toolId: "hash-generator", error: err });
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
        setProgress(null);
      }
    }
  }, [mode, text, file, selectedAlgos, hmacKey, useHmac, encoding, toast]);

  useEffect(() => {
    if (mode === "text") {
      const timer = setTimeout(() => generateHashes(), 300);
      return () => clearTimeout(timer);
    }
    generateHashes();
  }, [mode, generateHashes]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFiles = (files: File[] | FileList) => {
    const f = files instanceof FileList ? files[0] : files[0];
    if (!f) return;
    if (f.size > 100 * 1024 * 1024) {
      toast(`File too large: ${f.name}. Maximum size is 100MB.`, "error");
      return;
    }
    setFile(f);
  };

  return (
    <ToolWorkspace
      layout="split"
      tabs={{
        options: [
          { id: "text", label: "Text", icon: <Hash size={16} /> },
          { id: "file", label: "File", icon: <FileCode size={16} /> }
        ],
        activeId: mode,
        onChange: (id) => setMode(id as "text" | "file")
      }}
      input={
        <div className="flex flex-col h-full space-y-4">
          <AnimatePresence mode="wait">
            {mode === "text" ? (
              <m.div
                key="text-input"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col h-full space-y-2"
              >
                <div className="flex justify-between items-center px-1">
                  <label htmlFor="hash-text-input" className="text-sm font-bold text-text-2">Enter Text Content</label>
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-mono font-bold text-blue tabular-nums">{text.length} chars</span>
                    <button
                      type="button"
                      onClick={() => setText("")}
                      className="min-h-11 px-2 text-xs font-bold text-error hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <ToolInput
                  id="hash-text-input"
                  value={text}
                  onChange={setText}
                  placeholder="Type or paste content here..."
                  mono
                  className="flex-1 min-h-52 resize-none"
                />
              </m.div>
            ) : (
              <m.div
                key="file-input"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col h-full space-y-4"
              >
                <DropZone
                  onFilesSelected={handleFiles}
                  accept="*"
                  multiple={false}
                  title="Drop a file to hash"
                  description="All file types supported. Local processing only."
                  className="flex-1 min-h-52"
                />
                {file && (
                  <div className="bg-bg border border-border px-6 py-4 rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue/10 flex items-center justify-center text-blue">
                         <FileCode size={20} aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-bold truncate max-w-52">{file.name}</p>
                        <p className="text-xs font-bold uppercase tracking-widest-sm text-text-muted tabular-nums">{(file.size / 1024).toFixed(1)} KB</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove selected file"
                      onClick={() => setFile(null)}
                      className="min-h-11 min-w-11 flex items-center justify-center p-2 text-text-muted hover:text-error transition-all rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </m.div>
            )}
          </AnimatePresence>
        </div>
      }
      optionsPanel={
        <div className="space-y-6">
          <h3 className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Options</h3>
          
          <div className="space-y-4">
            <span id="hash-algos-label" className="text-sm font-bold text-text-2 block">Algorithms</span>
            <div role="group" aria-labelledby="hash-algos-label" className="grid grid-cols-2 gap-2">
              {ALGOS.map(algo => (
                <button
                  key={algo}
                  type="button"
                  aria-pressed={selectedAlgos.includes(algo)}
                  onClick={() => toggleAlgo(algo)}
                  className={cn(
                    "min-h-11 px-4 py-3 rounded-xl border text-xs font-bold uppercase tracking-widest-sm transition-all text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    selectedAlgos.includes(algo)
                      ? "bg-blue border-blue text-white shadow-md shadow-blue/20"
                      : "bg-bg border-border text-text-muted hover:border-blue/30"
                  )}
                >
                  {algo}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-border">
            <label htmlFor="hash-expected-input" className="text-sm font-bold text-text-2 block">Expected Hash (Verify)</label>
            <ToolInput
              id="hash-expected-input"
              value={expectedHash}
              onChange={setExpectedHash}
              placeholder="Paste hash to compare..."
              mono
            />
          </div>

          <div className="space-y-4 pt-4 border-t border-border">
            <span id="hash-encoding-label" className="text-sm font-bold text-text-2 block">Output Encoding</span>
            <div role="group" aria-labelledby="hash-encoding-label" className="flex p-1 bg-bg border border-border rounded-xl">
              {(['hex', 'base64'] as const).map(enc => (
                <button
                  key={enc}
                  type="button"
                  aria-pressed={encoding === enc}
                  onClick={() => setEncoding(enc)}
                  className={cn(
                    "min-h-11 flex-1 py-2 rounded-lg text-xs font-bold uppercase tracking-widest-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    encoding === enc ? "bg-surface text-blue shadow-sm" : "text-text-muted hover:text-text"
                  )}
                >
                  {enc}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <label htmlFor="hash-hmac-toggle" className="text-sm font-bold text-text-2 flex items-center gap-2">
                HMAC Support
              </label>
              <button
                id="hash-hmac-toggle"
                type="button"
                role="switch"
                aria-checked={useHmac}
                aria-label="Toggle HMAC mode"
                onClick={() => setHmac(!useHmac)}
                className={cn(
                  "min-h-11 px-2 flex items-center rounded-full transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                )}
              >
                <span className={cn(
                  "w-10 h-5 rounded-full relative block transition-all",
                  useHmac ? "bg-blue" : "bg-border"
                )}>
                  <span className={cn(
                    "absolute top-1 w-3 h-3 rounded-full bg-white transition-transform",
                    useHmac ? "translate-x-1" : "-translate-x-4"
                  )} />
                </span>
              </button>
            </div>

            {useHmac && (
              <m.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-3"
              >
                <ToolInput
                  id="hash-hmac-key-input"
                  label="HMAC Secret Key"
                  value={hmacKey}
                  onChange={setHmacKey}
                  placeholder="Enter HMAC Secret Key..."
                  type="password"
                />
                <p className="text-xs text-text-muted leading-relaxed italic">
                  HMAC uses a secret key for verifiable authentication.
                </p>
              </m.div>
            )}
          </div>

          <div className="p-4 bg-bg border border-border rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-blue">
              <Terminal size={14} />
              <span className="text-tiny font-bold uppercase tracking-widest-sm">Runtime Note</span>
            </div>
            <p className="text-tiny text-text-muted font-medium leading-relaxed">
              All operations are performed on-device using Web Crypto API and hash-wasm for streaming algorithms.
            </p>
          </div>
        </div>
      }
      output={
        <div className="space-y-6" aria-live="polite">
          <div className="flex items-center justify-between">
             <h3 className="text-xs font-bold uppercase tracking-widest-sm text-text-muted">Generated Hashes</h3>
             {progress && (
                <div className="text-xs font-bold text-blue uppercase tracking-widest flex items-center gap-2 tabular-nums">
                  <span className="animate-pulse">{progress.message}</span>
                  <span>{Math.round(progress.percent)}%</span>
                </div>
              )}
          </div>
          
          {useHmac && !hmacKey ? (
            <p className="text-sm text-text-muted italic">Enter an HMAC secret key in Options to compute HMAC digests.</p>
          ) : (
            <div className="grid gap-4">
              {selectedAlgos.map(algo => {
                const res = results[algo];
                const trimmedExpected = expectedHash.trim();
                const isMatch = trimmedExpected
                  ? encoding === 'hex'
                    ? (res?.value || '').toLowerCase() === trimmedExpected.toLowerCase()
                    : (res?.value || '') === trimmedExpected
                  : null;
                return (
                  <div key={algo} className="relative">
                    {trimmedExpected && res?.value && (
                      <div className={`absolute top-2 right-2 z-content px-2 py-1 rounded text-xs font-bold border ${isMatch ? 'bg-success/10 text-success border-success/20' : 'bg-error/10 text-error border-error/20'}`}>
                        {isMatch ? 'MATCH' : 'MISMATCH'}
                      </div>
                    )}
                    <ToolResultArea
                      key={algo}
                      label={useHmac ? `HMAC-${algo}` : algo}
                      value={res?.value || ''}
                      error={res?.error}
                      downloadFilename={`hash-${algo.toLowerCase()}.txt`}
                      contentClassName="min-h-16 h-auto"
                    />
                  </div>
                );
              })}
              
              {selectedAlgos.length === 0 && (
                <p className="text-sm text-text-muted italic">Select at least one algorithm.</p>
              )}
            </div>
          )}
        </div>
      }
      infoPanel={
        !isProcessing && Object.keys(results).length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 opacity-60 max-w-4xl mx-auto">
            {[
              { icon: ShieldCheck, title: "Web Crypto", desc: "Native browser security" },
              { icon: Lock, title: "Zero Uploads", desc: "Privacy by architecture" },
              { icon: Zap, title: "Multi-Algo", desc: "Generate multiple at once" }
            ].map((item, i) => {
              const Icon = item.icon as any;
              return (
                <div key={i} className="flex flex-col items-center text-center space-y-2 p-6 border border-border rounded-4xl">
                  <Icon className="text-blue" size={24} />
                  <h3 className="text-tiny font-bold uppercase tracking-widest-sm">{item.title}</h3>
                  <p className="text-tiny font-medium text-text-muted uppercase">{item.desc}</p>
                </div>
              );
            })}
          </div>
        ) : undefined
      }
    />
  );
}
