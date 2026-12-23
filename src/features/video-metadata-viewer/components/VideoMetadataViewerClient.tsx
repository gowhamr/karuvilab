"use client";

import React, { useState, useRef, useEffect } from "react";
import { MediaDropZone } from "@/components/ui/MediaDropZone";
import { MetricCard } from "@/components/ui/MetricCard";
import { MediaErrorBanner } from "@/components/system/MediaErrorBanner";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { logger } from "@/src/lib/logger";
import { FileSearch, Copy, Info, Video, Clock, Maximize, HardDrive, Box, X } from "lucide-react";
import { formatDuration, formatBytes } from "@/src/utils";
import { m, AnimatePresence } from "framer-motion";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

interface VideoMeta {
  name: string;
  size: number;
  type: string;
  duration: number;
  width: number;
  height: number;
  averageBitrateMbps: number;
}

export default function VideoMetadataViewerClient() {
  const { toast } = useToast();
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [status, setStatus] = useState<"idle" | "processing" | "complete" | "error">("idle");
  const [error, setError] = useState<{ code: string; title: string; description: string } | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrlRef.current) revokeUrl(videoUrlRef.current);
      abortControllerRef.current?.abort();
    };
  }, [revokeUrl]);

  const handleClear = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (videoUrlRef.current) {
      revokeUrl(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setFile(null);
    setMeta(null);
    setStatus("idle");
    setError(null);
  };

  const handleFileSelect = async (f: File) => {
    if (!f.type.startsWith("video/")) {
      setError({
        code: "UNSUPPORTED_FORMAT",
        title: "Unsupported Format",
        description: "Please select a valid video file."
      });
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (videoUrlRef.current) {
      revokeUrl(videoUrlRef.current);
      videoUrlRef.current = null;
    }

    setFile(f);
    setMeta(null);
    setStatus("processing");
    setError(null);

    const url = createUrl(f);
    videoUrlRef.current = url;
    const video = document.createElement("video");
    video.preload = "metadata";

    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    try {
      await new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          if (timeoutId !== null) clearTimeout(timeoutId);
          video.onloadedmetadata = null;
          video.onerror = null;
        };

        if (controller.signal.aborted) {
          cleanup();
          reject(new Error("Aborted"));
          return;
        }

        controller.signal.addEventListener("abort", () => {
          cleanup();
          reject(new Error("Aborted"));
        }, { once: true });

        timeoutId = setTimeout(() => {
          cleanup();
          reject(new Error("Metadata load timeout"));
        }, 8000);

        video.onloadedmetadata = () => {
          cleanup();
          resolve();
        };

        video.onerror = () => {
          cleanup();
          reject(new Error("Browser could not decode container metadata for this video"));
        };

        video.src = url;
      });

      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const averageBitrateMbps = duration > 0 ? Number(((f.size * 8) / (duration * 1000 * 1000)).toFixed(2)) : 0;

      setMeta({
        name: f.name,
        size: f.size,
        type: f.type,
        duration,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        averageBitrateMbps,
      });

      setStatus("complete");
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "Aborted") return;
      logger.error("Video metadata analysis failed", { error: err, toolId: "video-metadata-viewer" });
      setError({
        code: "PROCESSING_FAILED",
        title: "Analysis Failed",
        description: err instanceof Error ? err.message : "Could not read video metadata."
      });
      setStatus("error");
    } finally {
      abortControllerRef.current = null;
    }
  };

  const copyAsJson = async () => {
    if (!meta) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(meta, null, 2));
      toast("Metadata copied as JSON!");
    } catch {
      toast("Clipboard permission unavailable", "error");
    }
  };

  const containerLabel = file?.type.split("/")[1]?.toUpperCase() || "VIDEO";
  const aspectRatio = meta && meta.height > 0 ? `${(meta.width / meta.height).toFixed(2)}:1` : "—";

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <div className="w-full">
          {!file ? (
            <MediaDropZone
              type="video"
              accept="video/*"
              onFileSelect={(f) => void handleFileSelect(f)}
              description="Inspect dimensions, duration, container MIME type, and average bitrate locally"
            />
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                  <Video size={24} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text truncate">{file.name}</p>
                  <p className="text-xs text-text-4 font-bold uppercase">{formatBytes(file.size)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClear}
                className="min-h-11 flex items-center gap-2 px-4 py-2 bg-bg border border-border rounded-lg text-xs font-bold uppercase tracking-wider hover:text-error transition-all"
              >
                <X size={14} /> Clear File
              </button>
            </div>
          )}
        </div>
      }
      output={
        file && meta ? (
          <m.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg border border-border p-4 rounded-2xl">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                  <FileSearch size={20} />
                </div>
                <div>
                  <h3 className="font-black text-sm uppercase tracking-widest text-text">Metadata Report</h3>
                  <p className="text-xs font-bold text-text-4 uppercase">{status === "complete" ? "Analysis Complete" : "Inspecting..."}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyAsJson()}
                className="min-h-11 flex items-center gap-2 px-4 py-2 bg-surface border border-border rounded-lg text-xs font-bold uppercase tracking-wider hover:border-primary transition-all"
              >
                <Copy size={14} /> Copy JSON
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard label="Dimensions" value={`${meta.width} × ${meta.height}`} icon={Maximize} />
              <MetricCard label="Duration" value={formatDuration(meta.duration)} icon={Clock} />
              <MetricCard label="File Size" value={formatBytes(meta.size)} icon={HardDrive} />
              <MetricCard label="Container" value={containerLabel} icon={Box} />
            </div>

            <div className="bg-bg border border-border rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-border bg-surface flex items-center gap-3">
                <Info size={16} className="text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-3">Browser Media Stream Summary</h3>
              </div>
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-12">
                <div className="space-y-4">
                  <div className="flex justify-between items-center pb-4 border-b border-border/50">
                    <span className="text-xs font-black uppercase text-text-4">Aspect Ratio</span>
                    <span className="text-xs font-bold text-text">{aspectRatio}</span>
                  </div>
                  <div className="flex justify-between items-center pb-4 border-b border-border/50">
                    <span className="text-xs font-black uppercase text-text-4">Track Inspection</span>
                    <span className="text-xs font-medium text-text-3">HTML5 Video Metadata API</span>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between items-center pb-4 border-b border-border/50">
                    <span className="text-xs font-black uppercase text-text-4">MIME Type</span>
                    <span className="text-xs font-bold text-text">{meta.type || "Unknown"}</span>
                  </div>
                  <div className="flex justify-between items-center pb-4 border-b border-border/50">
                    <span className="text-xs font-black uppercase text-text-4">Avg. Total Bitrate</span>
                    <span className="text-xs font-bold text-text">{meta.averageBitrateMbps.toFixed(2)} Mbps</span>
                  </div>
                </div>
              </div>
            </div>
          </m.div>
        ) : undefined
      }
      infoPanel={
        <AnimatePresence>
          {error && (
            <MediaErrorBanner
              title={error.title}
              description={error.description}
              errorCode={error.code}
              changeFileAction={handleClear}
            />
          )}
        </AnimatePresence>
      }
    />
  );
}
