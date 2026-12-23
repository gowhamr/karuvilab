"use client";

import React, { useState, useRef, useEffect } from "react";
import { MediaDropZone } from "@/components/ui/MediaDropZone";
import { MediaStatusBadge } from "@/components/system/MediaStatusBadge";
import { MediaErrorBanner } from "@/components/system/MediaErrorBanner";
import { MetricCard } from "@/components/ui/MetricCard";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { logger } from "@/src/lib/logger";
import { Scissors, Play, Pause, Download, Timer, Box, Maximize } from "lucide-react";
import * as Slider from "@radix-ui/react-slider";
import { formatDuration } from "@/src/utils";
import { m, AnimatePresence } from "framer-motion";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

function pickRecorderMimeType(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return null;
  }
  const candidates = [
    { mimeType: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mimeType: "video/webm", ext: "webm" },
    { mimeType: "video/mp4", ext: "mp4" },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return null;
}

export default function VideoTrimClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const abortControllerRef = useRef<AbortController | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [range, setRange] = useState<number[]>([0, 0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [status, setStatus] = useState<"idle" | "processing" | "complete" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string; size: number; name: string } | null>(null);
  const [error, setError] = useState<{ code: string; title: string; description: string } | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      abortControllerRef.current?.abort();
      if (videoUrlRef.current) revokeUrl(videoUrlRef.current);
      if (resultUrlRef.current) revokeUrl(resultUrlRef.current);
    };
  }, [revokeUrl]);

  const resetTool = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (videoUrlRef.current) {
      revokeUrl(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setFile(null);
    setVideoUrl(null);
    setDuration(0);
    setRange([0, 0]);
    setIsPlaying(false);
    setResult(null);
    setError(null);
    setStatus("idle");
    setProgress(0);
  };

  const handleFileSelect = (f: File) => {
    if (!f.type.startsWith("video/")) {
      setError({
        code: "UNSUPPORTED_FORMAT",
        title: "Unsupported Format",
        description: "Please select a valid video file (MP4, WebM, MOV)."
      });
      return;
    }
    resetTool();
    const url = createUrl(f);
    videoUrlRef.current = url;
    setFile(f);
    setVideoUrl(url);
  };

  const onMetadataLoaded = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const d = Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0;
    setDuration(d);
    setRange([0, d]);
  };

  const handleTrim = async () => {
    const videoEl = videoRef.current;
    if (!file || !videoEl) return;

    const selectedSeconds = (range[1] || 0) - (range[0] || 0);
    if (selectedSeconds < 0.2) {
      setError({
        code: "INVALID_RANGE",
        title: "Selection Too Short",
        description: "Please select at least 0.2 seconds between start and end markers."
      });
      setStatus("error");
      return;
    }

    const recorderSpec = pickRecorderMimeType();
    const captureFn = (videoEl as unknown as { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream }).captureStream
      || (videoEl as unknown as { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
    if (!recorderSpec || !captureFn) {
      setError({
        code: "UNSUPPORTED_BROWSER",
        title: "Trimming Not Supported in Browser",
        description: "Your browser lacks MediaRecorder or captureStream() support for local stream recording."
      });
      setStatus("error");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const signal = controller.signal;

    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
    setError(null);
    setStatus("processing");
    setProgress(10);

    try {
      const stream = captureFn.call(videoEl);
      const recorder = new MediaRecorder(stream, { mimeType: recorderSpec.mimeType });
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        if (signal.aborted) return;
        const blob = new Blob(chunks, { type: recorderSpec.mimeType });
        const url = createUrl(blob);
        resultUrlRef.current = url;
        setResult({
          url,
          size: blob.size,
          name: `${(file.name || "video").replace(/\.[^.]+$/, "")}_trimmed.${recorderSpec.ext}`
        });
        setStatus("complete");
        setProgress(100);
        recorderRef.current = null;
      };

      videoEl.currentTime = range[0] || 0;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          videoEl.removeEventListener("seeked", onSeeked);
          resolve();
        };
        videoEl.addEventListener("seeked", onSeeked);
      });
      if (signal.aborted) return;

      recorder.start(250);
      await videoEl.play();

      const durationToRecord = selectedSeconds * 1000;
      const startTime = Date.now();
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(() => {
        if (signal.aborted) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          intervalRef.current = null;
          if (recorder.state !== "inactive") recorder.stop();
          videoEl.pause();
          return;
        }

        const elapsed = Date.now() - startTime;
        const p = Math.min(10 + (elapsed / durationToRecord) * 85, 95);
        setProgress(p);
        
        if (elapsed >= durationToRecord) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          intervalRef.current = null;
          if (recorder.state !== "inactive") recorder.stop();
          videoEl.pause();
        }
      }, 100);
    } catch (err: unknown) {
      if (signal.aborted) return;
      logger.error("Video trim failed", { error: err, toolId: "video-trim" });
      setError({
        code: "PROCESSING_FAILED",
        title: "Trim Failed",
        description: "Browser stream capture failed for this video. Try a different file or browser."
      });
      setStatus("error");
    }
  };

  const togglePreview = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      const start = range[0] || 0;
      const end = range[1] || duration;
      if (videoEl.currentTime < start || videoEl.currentTime >= end) {
        videoEl.currentTime = start;
      }
      void videoEl.play();
    } else {
      videoEl.pause();
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download = result.name;
    a.click();
  };

  const selectedDuration = Math.max(0, (range[1] || 0) - (range[0] || 0));

  return !file ? (
    <ToolWorkspace
      layout="stacked"
      input={
        <MediaDropZone
          type="video"
          accept="video/*"
          onFileSelect={handleFileSelect}
          description="Trim video segments locally via real-time browser stream recording (outputs WebM)"
        />
      }
    />
  ) : (
    <m.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <ToolWorkspace
        layout="split"
        input={
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-text-2">Video Editor</h3>
              <button
                type="button"
                onClick={resetTool}
                className="min-h-11 px-3 text-sm font-bold text-primary hover:text-primary/80 transition-colors"
              >
                Change File
              </button>
            </div>
            
            <div className="aspect-video relative bg-bg border border-border rounded-2xl overflow-hidden shadow-inner">
              <video
                ref={videoRef}
                src={videoUrl || undefined}
                className="w-full h-full object-contain"
                onLoadedMetadata={onMetadataLoaded}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={(e) => {
                  if (status !== "processing" && e.currentTarget.currentTime >= (range[1] || duration)) {
                    e.currentTarget.pause();
                    e.currentTarget.currentTime = range[0] || 0;
                  }
                }}
              />
              
              <div className="absolute top-4 left-4 flex items-center gap-3">
                <MediaStatusBadge status={status} />
              </div>
            </div>

            <div className="space-y-6">
              <div className="space-y-4">
                <div className="flex justify-between items-center text-xs font-bold uppercase tracking-wider text-text-4">
                  <span>{formatDuration(range[0] || 0)}</span>
                  <span className="text-primary bg-primary/10 px-2.5 py-0.5 rounded-full">
                    Selected: {formatDuration(selectedDuration)}
                  </span>
                  <span>{formatDuration(range[1] || duration)}</span>
                </div>

                <Slider.Root
                  className="relative flex items-center select-none touch-none w-full h-5"
                  value={range}
                  max={duration || 100}
                  step={0.1}
                  disabled={status === "processing"}
                  onValueChange={setRange}
                >
                  <Slider.Track className="bg-bg relative grow rounded-full h-1.5 border border-border">
                    <Slider.Range className="absolute bg-primary rounded-full h-full" />
                  </Slider.Track>
                  <Slider.Thumb 
                    className="block w-5 h-5 bg-surface border-2 border-primary shadow-lg rounded-full hover:scale-110 focus:outline-none focus:ring-4 focus:ring-primary/20 transition-transform" 
                    aria-label="Start time"
                  />
                  <Slider.Thumb 
                    className="block w-5 h-5 bg-surface border-2 border-primary shadow-lg rounded-full hover:scale-110 focus:outline-none focus:ring-4 focus:ring-primary/20 transition-transform" 
                    aria-label="End time"
                  />
                </Slider.Root>
                <p className="text-xs text-text-4">
                  Trimming re-records the selected range in real time using browser MediaRecorder.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={togglePreview}
                  disabled={status === "processing"}
                  className="min-h-12 flex items-center gap-2 px-6 py-3 bg-surface border border-border rounded-2xl text-xs font-bold uppercase tracking-wider hover:border-primary transition-all disabled:opacity-50"
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} className="fill-current" />}
                  {isPlaying ? "Pause" : "Play Selection"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleTrim()}
                  disabled={status === "processing"}
                  className="flex-1 min-h-12 flex items-center justify-center gap-3 py-3 bg-primary text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-primary/20 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
                >
                  <Scissors size={18} />
                  {status === "processing" ? `Recording ${Math.round(progress)}%` : "Record Trim"}
                </button>

                {status === "processing" && (
                  <button
                    type="button"
                    onClick={() => {
                      abortControllerRef.current?.abort();
                      setStatus("idle");
                    }}
                    className="min-h-12 px-5 py-3 bg-error/10 text-error border border-error/20 rounded-2xl text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        }
        output={
          <div className="space-y-6 flex flex-col h-full">
            <h3 className="font-bold text-text-2">File Details</h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <MetricCard 
                label="Original Size" 
                value={`${(file.size / 1024 / 1024).toFixed(2)} MB`} 
                icon={Box}
              />
              <MetricCard 
                label="Source Format" 
                value={file.type.split("/")[1]?.toUpperCase() || "MP4"} 
                icon={Maximize}
              />
              <MetricCard 
                label="Total Duration" 
                value={formatDuration(duration)} 
                icon={Timer}
              />
              <MetricCard 
                label="Selected" 
                value={formatDuration(selectedDuration)} 
                icon={Timer}
              />
            </div>

            <div className="flex-1 flex flex-col justify-end mt-4">
              <AnimatePresence mode="wait">
                {error ? (
                  <m.div 
                    key="error"
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    exit={{ opacity: 0, y: -10 }}
                  >
                    <MediaErrorBanner
                      title={error.title}
                      description={error.description}
                      errorCode={error.code}
                      changeFileAction={resetTool}
                    />
                  </m.div>
                ) : result ? (
                  <m.div
                    key="result"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="p-6 bg-success/5 border border-success/20 rounded-3xl flex flex-col gap-4 text-center items-center"
                  >
                    <div className="w-12 h-12 bg-success/10 rounded-2xl flex items-center justify-center text-success mb-2">
                      <Download />
                    </div>
                    <div>
                      <h3 className="font-black text-sm uppercase tracking-widest text-text">Trim Complete</h3>
                      <p className="text-xs font-bold text-text-4 uppercase mt-1">
                        {result.name} • {(result.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="w-full min-h-12 px-8 py-3 bg-success text-white rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-success/20 hover:opacity-90 active:scale-95 transition-all mt-2"
                    >
                      Download Video
                    </button>
                  </m.div>
                ) : (
                  <m.div 
                    key="placeholder"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex-1 flex items-center justify-center text-text-4 text-sm font-medium border-2 border-dashed border-border rounded-3xl min-h-48"
                  >
                    {status === "processing" ? "Recording selected video clip…" : "Trimmed video will appear here"}
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        }
      />
    </m.div>
  );
}
