"use client";

import React, { useState, useRef, useEffect, useId } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { Images, Play, Download, Trash2, Settings, Plus, Loader2, Image as ImageIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { MetricCard } from "@/components/ui/MetricCard";
import { MediaErrorBanner } from "@/components/system/MediaErrorBanner";
import { logger } from "@/src/lib/logger";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

interface Frame {
  id: string;
  url: string;
  file: File;
}

export default function GifCreatorClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [frames, setFrames] = useState<Frame[]>([]);
  const [delay, setDelay] = useState(200);
  const delayId = useId();
  const [status, setStatus] = useState<"idle" | "processing" | "complete" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const framesRef = useRef<Frame[]>([]);
  const resultUrlRef = useRef<string | null>(null);

  framesRef.current = frames;

  useEffect(() => {
    return () => {
      framesRef.current.forEach(f => revokeUrl(f.url));
      if (resultUrlRef.current) revokeUrl(resultUrlRef.current);
      abortControllerRef.current?.abort();
    };
  }, [revokeUrl]);

  const handleFiles = (f: FileList | File[]) => {
    const newFiles = Array.from(f).filter(file => file.type.startsWith("image/"));
    if (newFiles.length === 0) {
      setError("Please select PNG, JPG, or WebP image files.");
      return;
    }
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    const newFrames = newFiles.map(file => ({
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2),
      url: createUrl(file),
      file,
    }));
    setFrames(prev => [...prev, ...newFrames]);
    setResult(null);
    setError(null);
    setStatus("idle");
  };

  const removeFrame = (id: string) => {
    const frame = frames.find(f => f.id === id);
    if (frame) revokeUrl(frame.url);
    setFrames(prev => prev.filter(f => f.id !== id));
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  };

  const moveFrame = (index: number, delta: -1 | 1) => {
    setFrames(prev => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const item = next[index]!;
      next[index] = next[target]!;
      next[target] = item;
      return next;
    });
  };

  const handleCreate = async () => {
    if (frames.length < 2) {
      setError("Please add at least 2 images to create a GIF.");
      return;
    }

    setStatus("processing");
    setProgress(5);
    setError(null);

    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
      setResult(null);
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const signal = controller.signal;

    try {
      const firstFrame = frames[0]!;
      const firstImg = new Image();
      firstImg.src = firstFrame.url;
      await firstImg.decode();

      const width = firstImg.width;
      const height = firstImg.height;
      
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Failed to acquire 2D canvas context.");

      const frameBuffers: ArrayBuffer[] = [];

      for (let i = 0; i < frames.length; i++) {
        if (signal.aborted) throw new Error("Aborted");
        const frame = frames[i]!;
        const img = new Image();
        img.src = frame.url;
        await img.decode();

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const { data } = ctx.getImageData(0, 0, width, height);
        frameBuffers.push(data.buffer);
        setProgress(10 + (i / frames.length) * 30);

        const win = window as unknown as { scheduler?: { yield?: () => Promise<void> } };
        if (win.scheduler?.yield) {
          await win.scheduler.yield();
        } else {
          await new Promise(r => setTimeout(r, 0));
        }
      }

      const gifBytes = await workerManager.createGif(
        frameBuffers,
        width,
        height,
        delay,
        (p) => setProgress(40 + p.percent * 0.6),
        signal
      );

      const blob = new Blob([gifBytes as BlobPart], { type: "image/gif" });
      const url = createUrl(blob);
      resultUrlRef.current = url;

      setResult({ url, size: blob.size });
      setStatus("complete");
      setProgress(100);
    } catch (err: unknown) {
      if (err instanceof Error && (err.message === "Aborted" || err.name === "AbortError")) return;
      logger.error("GIF Encoding failed", { error: err, toolId: "gif-creator", action: "handleCreate" });
      setError(err instanceof Error ? err.message : "An error occurred while generating the GIF.");
      setStatus("error");
    } finally {
      abortControllerRef.current = null;
    }
  };

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        frames.length === 0 ? (
          <DropZone
            accept="image/png,image/jpeg,image/webp,image/*"
            multiple={true}
            onFilesSelected={handleFiles}
            title="Drop images here"
            description="Select multiple PNG, JPG, or WebP frames to build an animated GIF"
            icon={<ImageIcon className="w-10 h-10" />}
          />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary">
                  <Images />
                </div>
                <div>
                  <h3 className="font-black text-sm uppercase tracking-widest text-text">Frame List</h3>
                  <p className="text-xs font-bold text-text-4 uppercase">{frames.length} Frames Selected</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => document.getElementById('frame-upload')?.click()}
                  aria-label="Add more image frames"
                  title="Add More Frames"
                  className="min-w-11 min-h-11 p-3 bg-bg border border-border rounded-xl hover:border-primary hover:text-primary transition-all active:scale-95 shadow-sm flex items-center justify-center"
                >
                  <Plus size={18} />
                </button>
                <input
                  id="frame-upload"
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) handleFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            <div className="bg-bg/50 border border-border rounded-2xl p-4">
              <div className="flex flex-wrap gap-4" role="list" aria-label="GIF animation frames">
                {frames.map((frame, index) => (
                  <div
                    key={frame.id}
                    role="listitem"
                    className="relative group w-28 h-28 sm:w-32 sm:h-32 rounded-2xl border-2 border-border overflow-hidden bg-bg shadow-sm hover:border-primary/50 transition-colors"
                  >
                    <img src={frame.url} className="w-full h-full object-cover" alt={`Frame ${index + 1}: ${frame.file.name}`} />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-surface/90 border border-border text-xs font-bold text-text">
                      {index + 1}
                    </span>
                    <div className="absolute inset-x-0 bottom-0 bg-surface/90 border-t border-border p-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => moveFrame(index, -1)}
                        disabled={index === 0}
                        aria-label={`Move frame ${index + 1} earlier`}
                        className="min-w-8 min-h-8 flex items-center justify-center rounded-md text-text-3 hover:text-primary disabled:opacity-30"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFrame(frame.id)}
                        aria-label={`Remove frame ${index + 1}`}
                        className="min-w-8 min-h-8 flex items-center justify-center bg-error text-white rounded-md hover:opacity-90 transition-opacity"
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFrame(index, 1)}
                        disabled={index === frames.length - 1}
                        aria-label={`Move frame ${index + 1} later`}
                        className="min-w-8 min-h-8 flex items-center justify-center rounded-md text-text-3 hover:text-primary disabled:opacity-30"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      }
      optionsPanel={
        frames.length > 0 ? (
          <div className="flex flex-col space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-bold text-sm text-text-2">Settings</h3>
              <div className="flex items-center gap-2 px-4 py-2 bg-bg border border-border rounded-xl">
                <Settings size={14} className="text-text-4" />
                <label htmlFor={delayId} className="text-xs font-bold uppercase tracking-wider text-text-3">Delay:</label>
                <input
                  id={delayId}
                  type="number"
                  min="10"
                  max="5000"
                  value={delay}
                  onChange={(e) => setDelay(Math.max(10, parseInt(e.target.value, 10) || 100))}
                  className="w-16 bg-transparent border-none p-0 focus:ring-0 text-xs font-black tabular-nums"
                />
                <span className="text-xs font-bold text-text-4">ms</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MetricCard label="Frames" value={frames.length.toString()} icon={Images} />
              <MetricCard label="Frame Delay" value={`${delay}ms`} icon={Settings} />
              <MetricCard label="Duration" value={`${((frames.length * delay) / 1000).toFixed(1)}s`} icon={Play} />
            </div>
          </div>
        ) : undefined
      }
      output={
        frames.length > 0 ? (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={status === "processing" || frames.length < 2}
              className="w-full min-h-12 py-5 bg-primary text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-primary/20 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-3"
            >
              {status === "processing" ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  Encoding GIF {Math.round(progress)}%
                </>
              ) : (
                <>
                  <Play size={18} className="fill-current" />
                  {result ? "Regenerate GIF" : "Create Animated GIF"}
                </>
              )}
            </button>

            {status === "processing" && (
              <div className="w-full bg-elevated rounded-full h-1.5 overflow-hidden">
                <div 
                  className="bg-primary h-1.5 w-full origin-left rounded-full transition-transform duration-300" 
                  style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})` }} 
                />
              </div>
            )}

            <AnimatePresence>
              {error && (
                <MediaErrorBanner
                  title="GIF Creation Error"
                  description={error}
                  retryAction={handleCreate}
                />
              )}

              {result && (
                <m.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-8 bg-success/5 border border-success/20 rounded-4xl flex flex-col md:flex-row items-center justify-between gap-8"
                >
                  <div className="flex items-center gap-6">
                    <div className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-border shadow-lg rotate-3 bg-surface">
                      <img src={result.url} className="w-full h-full object-contain" alt="GIF Preview" />
                    </div>
                    <div>
                      <h3 className="font-black text-lg text-text tracking-tight uppercase">GIF is Ready!</h3>
                      <p className="text-xs font-bold text-text-4 uppercase">
                        {(result.size / 1024).toFixed(0)} KB • Animated GIF
                      </p>
                    </div>
                  </div>
                  <a
                    href={result.url}
                    download="created_by_karuvilab.gif"
                    className="w-full md:w-auto min-h-12 px-10 py-4 bg-success text-white rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-success/20 hover:opacity-90 active:scale-95 transition-all text-center inline-flex items-center justify-center gap-2"
                  >
                    <Download size={18} />
                    Download GIF
                  </a>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        ) : undefined
      }
    />
  );
}
