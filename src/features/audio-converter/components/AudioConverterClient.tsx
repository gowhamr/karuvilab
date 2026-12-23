"use client";

import React, { useState, useEffect, useRef } from "react";
import { MediaDropZone } from "@/components/ui/MediaDropZone";
import { MediaPreviewPlayer } from "@/components/ui/MediaPreviewPlayer";
import { MediaErrorBanner } from "@/components/system/MediaErrorBanner";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { Music, Download, Settings, Loader2 } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { logger } from "@/src/lib/logger";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

type Format = "mp3" | "wav";

export default function AudioConverterClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [targetFormat, setTargetFormat] = useState<Format>("mp3");
  const [status, setStatus] = useState<"idle" | "processing" | "complete" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string; size: number; name: string } | null>(null);
  const [error, setError] = useState<{ code: string; title: string; description: string } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) revokeUrl(audioUrlRef.current);
      if (resultUrlRef.current) revokeUrl(resultUrlRef.current);
      abortControllerRef.current?.abort();
    };
  }, [revokeUrl]);

  const resetTool = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (audioUrlRef.current) {
      revokeUrl(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (resultUrlRef.current) {
      revokeUrl(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setFile(null);
    setAudioUrl(null);
    setResult(null);
    setError(null);
    setStatus("idle");
    setProgress(0);
  };

  const handleFileSelect = (f: File) => {
    if (!f.type.startsWith("audio/")) {
      setError({
        code: "UNSUPPORTED_FORMAT",
        title: "Unsupported Format",
        description: "Please select a valid audio file."
      });
      return;
    }
    resetTool();
    const nextUrl = createUrl(f);
    audioUrlRef.current = nextUrl;
    setFile(f);
    setAudioUrl(nextUrl);
  };

  const handleConvert = async () => {
    if (!file) return;
    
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
    setProgress(5);

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const audioCtx = AudioCtx ? new AudioCtx() : null;

    try {
      if (!audioCtx) throw new Error("Web Audio API is not supported in this browser.");
      const arrayBuffer = await file.arrayBuffer();
      if (signal.aborted) throw new Error("Aborted");
      setProgress(20);
      
      const decodedAudio = await audioCtx.decodeAudioData(arrayBuffer);
      if (!decodedAudio) throw new Error("Failed to decode audio data.");
      setProgress(40);

      let resultBlob: Blob;

      if (targetFormat === "wav") {
        const channels: Float32Array[] = [];
        for (let i = 0; i < decodedAudio.numberOfChannels; i++) {
          channels.push(decodedAudio.getChannelData(i));
        }
        
        const wavBytes = await workerManager.encodeWav(
          channels,
          decodedAudio.sampleRate,
          (p) => setProgress(40 + p.percent * 0.6),
          signal
        );
        resultBlob = new Blob([wavBytes as BlobPart], { type: "audio/wav" });
      } else {
        const left = decodedAudio.getChannelData(0);
        const right = decodedAudio.numberOfChannels > 1 ? decodedAudio.getChannelData(1) : null;
        if (signal.aborted) throw new Error("Aborted");

        const mp3Bytes = await workerManager.encodeMp3(
          left,
          right,
          decodedAudio.sampleRate,
          (p) => setProgress(40 + p.percent * 0.6),
          signal
        );
        resultBlob = new Blob([mp3Bytes as BlobPart], { type: "audio/mp3" });
      }

      const url = createUrl(resultBlob);
      resultUrlRef.current = url;
      setResult({
        url,
        size: resultBlob.size,
        name: (file.name || "audio").replace(/\.[^.]+$/, "") + "." + targetFormat
      });
      setStatus("complete");
      setProgress(100);
    } catch (err: unknown) {
      if (err instanceof Error && (err.message === "Aborted" || err.name === "AbortError")) return;
      logger.error("Audio conversion failed", { error: err, toolId: "audio-converter", action: "handleConvert" });
      setError({
        code: "PROCESSING_FAILED",
        title: "Conversion Failed",
        description: err instanceof Error ? err.message : "Failed to process audio file."
      });
      setStatus("error");
    } finally {
      abortControllerRef.current = null;
      if (audioCtx && audioCtx.state !== "closed") {
        void audioCtx.close().catch(() => {});
      }
    }
  };

  return (
    <div className="space-y-8">
      {!file ? (
        <MediaDropZone
          type="audio"
          accept="audio/*"
          onFileSelect={handleFileSelect}
          description="Convert audio between WAV and MP3 locally"
        />
      ) : (
        <ToolWorkspace
          layout="split"
          input={
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-primary">
                  <Music className="w-5 h-5" />
                  <h3 className="font-black text-sm uppercase tracking-widest">Source Audio</h3>
                </div>
                <button
                  type="button"
                  onClick={resetTool}
                  className="min-h-11 px-3 text-xs font-bold uppercase tracking-widest text-text-4 hover:text-text transition-colors"
                >
                  Change File
                </button>
              </div>
              {audioUrl && <MediaPreviewPlayer type="audio" url={audioUrl} className="bg-bg border-none" />}
            </div>
          }
          optionsPanel={
            <div className="space-y-6">
              <div className="flex items-center gap-3 text-primary">
                <Settings className="w-5 h-5" />
                <h3 className="font-black text-sm uppercase tracking-widest">Target Format</h3>
              </div>
              
              <div className="grid grid-cols-2 gap-3" role="group" aria-label="Target audio format">
                {(["mp3", "wav"] as Format[]).map(f => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={targetFormat === f}
                    onClick={() => setTargetFormat(f)}
                    className={`min-h-12 py-3 rounded-2xl text-xs font-bold uppercase tracking-widest transition-all ${
                      targetFormat === f 
                        ? "bg-primary text-white shadow-lg shadow-primary/20" 
                        : "bg-bg border border-border text-text-4 hover:border-primary/30"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void handleConvert()}
                  disabled={status === "processing"}
                  className="flex-1 min-h-12 py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-primary/20 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-3"
                >
                  {status === "processing" ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      Converting {Math.round(progress)}%
                    </>
                  ) : (
                    <>
                      <Download size={18} />
                      Convert to {targetFormat.toUpperCase()}
                    </>
                  )}
                </button>
                {status === "processing" && (
                  <button
                    type="button"
                    onClick={() => {
                      abortControllerRef.current?.abort();
                      setStatus("idle");
                    }}
                    className="min-h-12 px-5 py-4 bg-error/10 text-error border border-error/20 rounded-2xl font-bold uppercase tracking-wider text-xs"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {status === "processing" && (
                <div className="w-full bg-elevated rounded-full h-1.5 overflow-hidden mt-2">
                  <div 
                    className="bg-primary h-1.5 w-full rounded-full transition-transform duration-300 origin-left" 
                    style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})` }} 
                  />
                </div>
              )}
            </div>
          }
          output={
            <div className="h-full flex flex-col space-y-6">
              <div className="flex items-center gap-3 text-primary">
                <Download className="w-5 h-5" />
                <h3 className="font-black text-sm uppercase tracking-widest">Result</h3>
              </div>

              <div className="flex-1 flex flex-col relative">
                <AnimatePresence mode="wait">
                  {error && (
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
                        retryAction={handleConvert}
                        changeFileAction={resetTool}
                      />
                    </m.div>
                  )}

                  {result && !error && (
                    <m.div
                      key="result"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="p-8 bg-success/5 border border-success/20 rounded-4xl flex flex-col items-center justify-center gap-6 h-full min-h-48"
                    >
                      <div className="w-16 h-16 bg-success/10 rounded-2xl flex items-center justify-center text-success text-xl font-black mb-2">
                        {targetFormat.toUpperCase()}
                      </div>
                      <div className="text-center space-y-2">
                        <h3 className="font-black text-lg uppercase tracking-widest text-text">Conversion Ready</h3>
                        <p className="text-sm font-bold text-text-4 uppercase">
                          {result.name} • {(result.size / 1024).toFixed(0)} KB
                        </p>
                      </div>
                      <a
                        href={result.url}
                        download={result.name}
                        className="w-full min-h-12 flex items-center justify-center px-10 py-4 bg-success text-white rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-success/20 hover:opacity-90 active:scale-95 transition-all text-center mt-2"
                      >
                        Download Result
                      </a>
                    </m.div>
                  )}

                  {!result && !error && (
                    <m.div 
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="h-full min-h-48 flex items-center justify-center border-2 border-dashed border-border rounded-3xl text-text-4 text-sm font-medium p-8 text-center"
                    >
                      {status === "processing" ? "Encoding audio stream…" : "Select a target format and click Convert"}
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}
