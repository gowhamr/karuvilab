"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Mic, Video, VideoOff, Settings, Camera as CameraIcon, RefreshCw } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { logger } from "@/src/lib/logger";
import { blobManager } from "@/src/lib/blob-manager";

export default function MicCameraTesterClient() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<string>("");
  const [selectedAudio, setSelectedAudio] = useState<string>("");
  const [isInitializing, setIsInitializing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyzerRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices()
      .then(deviceList => {
        setDevices(deviceList);
        const videoInputs = deviceList.filter(d => d.kind === "videoinput");
        const audioInputs = deviceList.filter(d => d.kind === "audioinput");
        if (videoInputs.length > 0 && videoInputs[0]) setSelectedVideo(videoInputs[0].deviceId);
        if (audioInputs.length > 0 && audioInputs[0]) setSelectedAudio(audioInputs[0].deviceId);
      })
      .catch(err => {
        logger.warn("Could not enumerate media devices", { error: String(err) });
      });
  }, []);

  const stopTest = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyzerRef.current = null;
    setStream(null);
    setAudioLevel(0);
    setIsInitializing(false);
  }, []);

  const startTest = useCallback(async (overrideVideoId?: string, overrideAudioId?: string) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Media devices API is unavailable in this browser context.");
      return;
    }
    stopTest();
    setIsInitializing(true);
    setError(null);

    const targetVideo = overrideVideoId ?? selectedVideo;
    const targetAudio = overrideAudioId ?? selectedAudio;

    try {
      const constraints: MediaStreamConstraints = {
        video: targetVideo ? { deviceId: { exact: targetVideo } } : true,
        audio: targetAudio ? { deviceId: { exact: targetAudio } } : true,
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = mediaStream;
      setStream(mediaStream);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }

      // Audio analysis
      const ctx = new AudioContext();
      audioContextRef.current = ctx;
      analyzerRef.current = ctx.createAnalyser();
      const source = ctx.createMediaStreamSource(mediaStream);
      source.connect(analyzerRef.current);
      analyzerRef.current.fftSize = 256;

      const bufferLength = analyzerRef.current.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateAudioLevel = () => {
        if (analyzerRef.current) {
          analyzerRef.current.getByteFrequencyData(dataArray);
          const sum = dataArray.reduce((a, b) => a + b, 0);
          setAudioLevel(sum / bufferLength);
        }
        animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
      };
      updateAudioLevel();

      // Refresh device list to get true labels once permission is granted
      navigator.mediaDevices.enumerateDevices().then(setDevices).catch(() => {});
    } catch (err: unknown) {
      logger.error("Failed to start media stream", { error: String(err) });
      const errName = err instanceof DOMException ? err.name : "";
      const errMsg = err instanceof Error ? err.message : "";
      setError(
        errName === 'NotAllowedError'
          ? "Permission denied. Please allow camera and microphone access in your browser settings."
          : (errMsg || "Could not access hardware. Ensure it is not in use by another app.")
      );
    } finally {
      setIsInitializing(false);
    }
  }, [selectedVideo, selectedAudio, stopTest]);

  useEffect(() => {
    return () => stopTest();
  }, [stopTest]);

  const takeSnapshot = () => {
    if (!videoRef.current || !canvasRef.current || !stream) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) {
          blobManager.download(blob, `snapshot-${Date.now()}.png`);
        }
      }, 'image/png');
    }
  };

  const handleDeviceChange = (kind: "video" | "audio", deviceId: string) => {
    const nextVideo = kind === "video" ? deviceId : selectedVideo;
    const nextAudio = kind === "audio" ? deviceId : selectedAudio;
    if (kind === "video") setSelectedVideo(deviceId);
    else setSelectedAudio(deviceId);

    if (streamRef.current) {
      void startTest(nextVideo, nextAudio);
    }
  };

  return (
    <div className="space-y-8">
      {/* Error Recovery Banner */}
      <AnimatePresence>
        {error && (
          <m.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className="p-4 bg-error/10 border border-error/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-error"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-error motion-safe:animate-pulse" />
              <div>
                <p className="text-sm font-bold">Failed to load media devices</p>
                <p className="text-xs uppercase tracking-widest opacity-80 mt-1">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => startTest()}
              className="min-h-11 px-4 py-2 bg-error text-light-text rounded-lg text-xs font-bold uppercase tracking-widest hover:opacity-90 flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
            </button>
          </m.div>
        )}
      </AnimatePresence>

      <ToolWorkspace
        input={
          <div className="space-y-8">
            {/* Device Selectors */}
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="video-select" className="text-tiny font-bold uppercase tracking-widest-sm text-text-3 ml-2 block">Camera</label>
                <select
                  id="video-select"
                  className="w-full min-h-11 px-4 py-3 bg-bg border border-border rounded-xl text-sm font-medium focus:ring-2 focus:ring-primary outline-none"
                  value={selectedVideo}
                  onChange={(e) => handleDeviceChange("video", e.target.value)}
                  disabled={isInitializing}
                >
                  {devices.filter(d => d.kind === "videoinput").map(d => (
                    <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.substring(0, 5)}...`}</option>
                  ))}
                  {devices.filter(d => d.kind === "videoinput").length === 0 && <option value="">Default Camera</option>}
                </select>
              </div>

              <div className="space-y-2">
                <label htmlFor="audio-select" className="text-tiny font-bold uppercase tracking-widest-sm text-text-3 ml-2 block">Microphone</label>
                <select
                  id="audio-select"
                  className="w-full min-h-11 px-4 py-3 bg-bg border border-border rounded-xl text-sm font-medium focus:ring-2 focus:ring-primary outline-none"
                  value={selectedAudio}
                  onChange={(e) => handleDeviceChange("audio", e.target.value)}
                  disabled={isInitializing}
                >
                  {devices.filter(d => d.kind === "audioinput").map(d => (
                    <option key={d.deviceId} value={d.deviceId}>{d.label || `Mic ${d.deviceId.substring(0, 5)}...`}</option>
                  ))}
                  {devices.filter(d => d.kind === "audioinput").length === 0 && <option value="">Default Microphone</option>}
                </select>
              </div>
            </div>

            {/* Audio Meter */}
            <div className="space-y-3">
              <dl className="flex justify-between items-end">
                <dt className="text-sm font-bold flex items-center gap-2">
                  <Mic className="w-4 h-4 text-primary" aria-hidden="true" />
                  Input Level
                </dt>
                <dd className="text-xs font-bold text-text-3 tabular-nums w-8 text-right">{Math.round(audioLevel)}%</dd>
              </dl>
              <svg
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
                className="w-full h-3 bg-bg rounded-full overflow-hidden border border-border"
                role="meter"
                aria-valuenow={Math.round(audioLevel)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Microphone audio input level"
              >
                <rect x="0" y="0" width="100" height="8" rx="4" fill="var(--bg)" />
                <rect x="0" y="0" width={Math.max(0, Math.min(100, audioLevel * 1.5))} height="8" rx="4" fill="var(--primary)" />
              </svg>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={stream ? stopTest : () => startTest()}
                disabled={isInitializing}
                aria-label={stream ? "Stop camera and microphone test" : "Start camera and microphone test"}
                className={`min-h-11 flex items-center justify-center gap-2 py-3.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all cursor-pointer ${
                  stream
                    ? 'bg-error/10 text-error border border-error/30 hover:bg-error/20'
                    : 'bg-primary text-light-text hover:bg-primary-hover shadow-md'
                } disabled:opacity-50`}
              >
                {stream ? <><VideoOff className="w-4 h-4" aria-hidden="true" /> Stop Test</> : <><Video className="w-4 h-4" aria-hidden="true" /> Start Test</>}
              </button>

              <button
                type="button"
                onClick={takeSnapshot}
                disabled={!stream || isInitializing}
                className="min-h-11 flex items-center justify-center gap-2 py-3.5 bg-surface border border-border rounded-xl font-black text-xs uppercase tracking-widest text-text-2 hover:border-primary hover:text-primary transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <CameraIcon className="w-4 h-4" aria-hidden="true" /> Snapshot
              </button>
            </div>
          </div>
        }
        output={
          <div className="relative w-full aspect-video bg-elevated rounded-2xl overflow-hidden border border-border flex items-center justify-center h-full min-h-[300px]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transition-opacity duration-300 ${stream && !isInitializing ? 'opacity-100' : 'opacity-0'}`}
            />

            {(!stream || isInitializing) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center space-y-4 text-text-3 bg-bg/50 backdrop-blur-sm">
                {isInitializing ? (
                  <RefreshCw className="w-12 h-12 animate-spin text-primary" aria-hidden="true" />
                ) : (
                  <>
                    <VideoOff className="w-16 h-16 opacity-20" aria-hidden="true" />
                    <p className="text-sm font-medium uppercase tracking-widest text-text-3">Stream Inactive</p>
                  </>
                )}
              </div>
            )}

            {stream && !isInitializing && (
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none">
                <div className="px-3 py-1.5 bg-bg/80 backdrop-blur-md rounded-full border border-border flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-success motion-safe:animate-pulse" />
                  <span className="text-tiny font-black text-text uppercase tracking-widest">Live</span>
                </div>
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          </div>
        }
        infoPanel={
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <dl className="p-4 bg-surface border border-border rounded-2xl space-y-1">
              <dt className="text-tiny font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                <Settings className="w-3 h-3" aria-hidden="true" /> Privacy
              </dt>
              <dd className="text-xs font-bold text-text-2 leading-tight">Stream never leaves browser</dd>
            </dl>
            <dl className="p-4 bg-surface border border-border rounded-2xl space-y-1">
              <dt className="text-tiny font-black text-success uppercase tracking-widest flex items-center gap-1.5">
                <RefreshCw className="w-3 h-3" aria-hidden="true" /> Latency
              </dt>
              <dd className="text-xs font-bold text-text-2 leading-tight">Zero-delay local loopback</dd>
            </dl>
          </div>
        }
      />
    </div>
  );
}
