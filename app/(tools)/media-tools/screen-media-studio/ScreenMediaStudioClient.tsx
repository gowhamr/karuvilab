"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  AudioLines,
  Download,
  Film,
  Loader2,
  Mic,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { blobManager } from "@/src/lib/blob-manager";
import { workerManager } from "@/src/workers/manager";
import { logger } from "@/src/lib/logger";

type StudioTab = "recorder" | "gif" | "audio";
type RecorderStatus = "idle" | "requesting" | "recording" | "paused" | "stopped";
type TaskStatus = "idle" | "processing" | "complete" | "error";
type AudioFormat = "wav" | "mp3";

interface TabItem {
  id: StudioTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

const STUDIO_TABS: readonly TabItem[] = [
  { id: "recorder", label: "Screen Recorder", shortLabel: "Record", icon: Monitor },
  { id: "gif", label: "Video → GIF", shortLabel: "Video→GIF", icon: Film },
  { id: "audio", label: "Extract Audio", shortLabel: "Audio", icon: AudioLines },
];

const RECORDER_MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
] as const;

interface RecordedResult {
  blob: Blob;
  url: string;
  mimeType: string;
  size: number;
  durationSec: number;
  fileName: string;
}

interface GifResult {
  blob: Blob;
  url: string;
  size: number;
  width: number;
  height: number;
  frameCount: number;
  fileName: string;
}

interface AudioResult {
  blob: Blob;
  url: string;
  size: number;
  format: AudioFormat;
  sampleRate: number;
  channelCount: number;
  durationSec: number;
  fileName: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${String(hrs).padStart(2, "0")}:${mm}:${ss}` : `${mm}:${ss}`;
}

function baseFileName(name: string, fallback: string): string {
  const cleaned = (name || fallback).replace(/\.[^.]+$/, "").trim();
  return cleaned.replace(/[^a-zA-Z0-9._-]+/g, "-") || fallback;
}

function makeAbortError(): Error {
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === "AbortError" || err.message === "Aborted");
}

function pickSupportedRecorderMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  if (typeof MediaRecorder.isTypeSupported !== "function") return null;
  for (const candidate of RECORDER_MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser-specific MIME probe exceptions
    }
  }
  return null;
}

function waitForYield(): Promise<void> {
  const win = window as unknown as { scheduler?: { yield?: () => Promise<void> } };
  if (typeof win.scheduler?.yield === "function") {
    return win.scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function waitForVideoEvent(
  video: HTMLVideoElement,
  eventName: "loadedmetadata" | "seeked",
  signal: AbortSignal,
  timeoutMs = 10000
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(makeAbortError());
      return;
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for video ${eventName}. Try a shorter clip or a browser-supported codec.`));
    }, timeoutMs);

    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener(eventName, onSuccess);
      video.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };

    const onSuccess = () => {
      cleanup();
      resolve();
    };

    const onError = () => {
      cleanup();
      reject(new Error("Browser failed to decode this video file."));
    };

    const onAbort = () => {
      cleanup();
      reject(makeAbortError());
    };

    video.addEventListener(eventName, onSuccess, { once: true });
    video.addEventListener("error", onError, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function computeScaledDimensions(srcW: number, srcH: number, maxWidth: number): { width: number; height: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const targetW = Math.max(1, Math.min(safeSrcW, Math.round(maxWidth)));
  const targetH = Math.max(1, Math.round((safeSrcH * targetW) / safeSrcW));
  return { width: targetW, height: targetH };
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export default function ScreenMediaStudioClient() {
  const baseId = useId();
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const isMountedRef = useRef(true);

  // Active tab + keyboard roving focus refs
  const [activeTab, setActiveTab] = useState<StudioTab>("recorder");
  const tabRefs = useRef<Partial<Record<StudioTab, HTMLButtonElement | null>>>({});

  // ── Tab 1: Screen Recorder state ────────────────────────────────────────────
  const [recorderSupported, setRecorderSupported] = useState(true);
  const [isSecureCtx, setIsSecureCtx] = useState(true);
  const [includeMic, setIncludeMic] = useState(false);
  const [recorderStatus, setRecorderStatus] = useState<RecorderStatus>("idle");
  const [recorderMime, setRecorderMime] = useState<string>("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recorderError, setRecorderError] = useState<string | null>(null);
  const [recorderNotice, setRecorderNotice] = useState<string | null>(null);
  const [recordedResult, setRecordedResult] = useState<RecordedResult | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const activeStreamsRef = useRef<MediaStream[]>([]);
  const trackEndedCleanupsRef = useRef<Array<() => void>>([]);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recorderUrlRef = useRef<string | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const activeRunStartMsRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const recorderSessionRef = useRef(0);

  // ── Tab 2: Video → GIF state ────────────────────────────────────────────────
  const [gifFile, setGifFile] = useState<File | null>(null);
  const [gifVideoUrl, setGifVideoUrl] = useState<string | null>(null);
  const [gifVideoMeta, setGifVideoMeta] = useState<{ duration: number; width: number; height: number } | null>(null);
  const [gifStartSec, setGifStartSec] = useState(0);
  const [gifDurationSec, setGifDurationSec] = useState(5);
  const [gifFps, setGifFps] = useState(6);
  const [gifMaxWidth, setGifMaxWidth] = useState(420);
  const [gifStatus, setGifStatus] = useState<TaskStatus>("idle");
  const [gifProgress, setGifProgress] = useState(0);
  const [gifStage, setGifStage] = useState("");
  const [gifError, setGifError] = useState<string | null>(null);
  const [gifResult, setGifResult] = useState<GifResult | null>(null);

  const gifVideoUrlRef = useRef<string | null>(null);
  const gifResultUrlRef = useRef<string | null>(null);
  const gifAbortRef = useRef<AbortController | null>(null);
  const gifHiddenVideoRef = useRef<HTMLVideoElement | null>(null);

  // ── Tab 3: Extract Audio state ──────────────────────────────────────────────
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioFormat, setAudioFormat] = useState<AudioFormat>("wav");
  const [audioStatus, setAudioStatus] = useState<TaskStatus>("idle");
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioStage, setAudioStage] = useState("");
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [audioResult, setAudioResult] = useState<AudioResult | null>(null);

  const audioResultUrlRef = useRef<string | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Detect browser capture capabilities on mount
  useEffect(() => {
    const supported =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getDisplayMedia) &&
      typeof MediaRecorder !== "undefined";
    const secure = typeof window !== "undefined" ? window.isSecureContext : true;
    setRecorderSupported(supported);
    setIsSecureCtx(secure);
  }, []);

  // Helper: clear elapsed timer
  const clearElapsedTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  // Helper: stop every captured track & remove ended listeners
  const stopAllCapturedTracks = useCallback(() => {
    for (const cleanup of trackEndedCleanupsRef.current) {
      cleanup();
    }
    trackEndedCleanupsRef.current = [];
    for (const stream of activeStreamsRef.current) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Track may already be ended
        }
      }
    }
    activeStreamsRef.current = [];
  }, []);

  // Helper: close active AudioContext
  const closeActiveAudioCtx = useCallback(() => {
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
  }, []);

  // Helper: release hidden seeking video element
  const releaseHiddenVideo = useCallback(() => {
    const vid = gifHiddenVideoRef.current;
    gifHiddenVideoRef.current = null;
    if (vid) {
      vid.pause();
      vid.removeAttribute("src");
      try {
        vid.load();
      } catch {
        // Ignore teardown errors
      }
    }
  }, []);

  // Global unmount cleanup
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      recorderSessionRef.current += 1;
      clearElapsedTimer();

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        try {
          recorder.stop();
        } catch {
          // Ignore stop errors during unmount
        }
      }
      stopAllCapturedTracks();
      recordedChunksRef.current = [];

      gifAbortRef.current?.abort();
      gifAbortRef.current = null;
      releaseHiddenVideo();

      audioAbortRef.current?.abort();
      audioAbortRef.current = null;
      closeActiveAudioCtx();

      if (recorderUrlRef.current) {
        revokeUrl(recorderUrlRef.current);
        recorderUrlRef.current = null;
      }
      if (gifVideoUrlRef.current) {
        revokeUrl(gifVideoUrlRef.current);
        gifVideoUrlRef.current = null;
      }
      if (gifResultUrlRef.current) {
        revokeUrl(gifResultUrlRef.current);
        gifResultUrlRef.current = null;
      }
      if (audioResultUrlRef.current) {
        revokeUrl(audioResultUrlRef.current);
        audioResultUrlRef.current = null;
      }
    };
  }, [clearElapsedTimer, closeActiveAudioCtx, releaseHiddenVideo, revokeUrl, stopAllCapturedTracks]);

  // ── Keyboard navigation for role="tablist" ──────────────────────────────────
  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const count = STUDIO_TABS.length;
    let nextIndex = -1;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % count;
    else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + count) % count;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = count - 1;
    if (nextIndex === -1) return;

    e.preventDefault();
    const target = STUDIO_TABS[nextIndex];
    if (!target) return;
    setActiveTab(target.id);
    tabRefs.current[target.id]?.focus();
  };

  // ── Tab 1 actions: Screen Recorder ──────────────────────────────────────────
  const startElapsedTick = useCallback(() => {
    clearElapsedTimer();
    activeRunStartMsRef.current = performance.now();
    timerIntervalRef.current = window.setInterval(() => {
      if (!isMountedRef.current || activeRunStartMsRef.current === null) return;
      const totalMs = accumulatedMsRef.current + (performance.now() - activeRunStartMsRef.current);
      setElapsedSec(totalMs / 1000);
    }, 250);
  }, [clearElapsedTimer]);

  const stopElapsedTick = useCallback(() => {
    if (activeRunStartMsRef.current !== null) {
      accumulatedMsRef.current += performance.now() - activeRunStartMsRef.current;
      activeRunStartMsRef.current = null;
    }
    clearElapsedTimer();
    if (isMountedRef.current) {
      setElapsedSec(accumulatedMsRef.current / 1000);
    }
  }, [clearElapsedTimer]);

  const clearRecordedOutput = useCallback(() => {
    if (recorderUrlRef.current) {
      revokeUrl(recorderUrlRef.current);
      recorderUrlRef.current = null;
    }
    if (isMountedRef.current) {
      setRecordedResult(null);
    }
  }, [revokeUrl]);

  const handleStopRecording = useCallback(() => {
    stopElapsedTick();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch (err) {
        logger.error("MediaRecorder stop failed", {
          toolId: "screen-media-studio",
          action: "stopRecording",
          error: err,
        });
        stopAllCapturedTracks();
        if (isMountedRef.current) {
          setRecorderError("Could not cleanly finalize recording.");
          setRecorderStatus("idle");
        }
      }
    } else {
      stopAllCapturedTracks();
      if (isMountedRef.current) {
        setRecorderStatus("idle");
      }
    }
  }, [stopAllCapturedTracks, stopElapsedTick]);

  const handleStartRecording = async () => {
    if (!recorderSupported) {
      setRecorderError("Screen recording is not supported in this browser.");
      return;
    }
    if (!isSecureCtx) {
      setRecorderError("Screen capture requires HTTPS or localhost.");
      return;
    }

    const sessionId = ++recorderSessionRef.current;
    clearRecordedOutput();
    stopAllCapturedTracks();
    clearElapsedTimer();
    accumulatedMsRef.current = 0;
    activeRunStartMsRef.current = null;
    recordedChunksRef.current = [];

    setRecorderError(null);
    setRecorderNotice(null);
    setElapsedSec(0);
    setRecorderStatus("requesting");

    let displayStream: MediaStream | null = null;
    let micStream: MediaStream | null = null;

    try {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      if (!isMountedRef.current || recorderSessionRef.current !== sessionId) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      activeStreamsRef.current.push(displayStream);

      if (includeMic) {
        try {
          if (typeof navigator.mediaDevices.getUserMedia === "function") {
            micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!isMountedRef.current || recorderSessionRef.current !== sessionId) {
              micStream.getTracks().forEach((t) => t.stop());
              stopAllCapturedTracks();
              return;
            }
            activeStreamsRef.current.push(micStream);
          } else {
            setRecorderNotice("Microphone capture is unavailable in this browser — recording screen stream only.");
          }
        } catch (micErr) {
          logger.warn("Microphone capture unavailable", {
            toolId: "screen-media-studio",
            action: "getUserMedia",
            error: micErr,
          });
          if (isMountedRef.current && recorderSessionRef.current === sessionId) {
            setRecorderNotice(
              "Microphone permission was denied or no mic was detected — recording screen/system audio only."
            );
          }
        }
      }

      const combinedTracks: MediaStreamTrack[] = [
        ...displayStream.getVideoTracks(),
        ...displayStream.getAudioTracks(),
        ...(micStream ? micStream.getAudioTracks() : []),
      ];

      if (combinedTracks.length === 0) {
        throw new Error("No video or audio tracks were returned by the capture prompt.");
      }

      const combinedStream = new MediaStream(combinedTracks);
      const chosenMime = pickSupportedRecorderMime();
      const recorder = chosenMime
        ? new MediaRecorder(combinedStream, { mimeType: chosenMime })
        : new MediaRecorder(combinedStream);

      mediaRecorderRef.current = recorder;
      const effectiveMime = recorder.mimeType || chosenMime || "video/webm";
      setRecorderMime(effectiveMime);

      // Stop recorder and all tracks when browser "Stop sharing" fires
      for (const track of displayStream.getVideoTracks()) {
        const onEnded = () => {
          if (recorderSessionRef.current !== sessionId) return;
          handleStopRecording();
        };
        track.addEventListener("ended", onEnded);
        trackEndedCleanupsRef.current.push(() => track.removeEventListener("ended", onEnded));
      }

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (recorderSessionRef.current !== sessionId) return;
        stopElapsedTick();
        stopAllCapturedTracks();
        mediaRecorderRef.current = null;
        if (isMountedRef.current) {
          setRecorderError("MediaRecorder encountered an encoding error while capturing.");
          setRecorderStatus("idle");
        }
      };

      recorder.onstop = () => {
        if (recorderSessionRef.current !== sessionId) {
          stopAllCapturedTracks();
          return;
        }
        stopElapsedTick();
        stopAllCapturedTracks();
        mediaRecorderRef.current = null;

        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        const finalMime = recorder.mimeType || effectiveMime;
        const blob = new Blob(chunks, { type: finalMime });

        if (!isMountedRef.current) return;

        if (blob.size === 0) {
          setRecorderError("Recording stopped without capturing any media frames.");
          setRecorderStatus("idle");
          return;
        }

        const ext = finalMime.toLowerCase().includes("mp4") ? "mp4" : "webm";
        const url = createUrl(blob);
        if (recorderUrlRef.current) revokeUrl(recorderUrlRef.current);
        recorderUrlRef.current = url;

        const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        setRecordedResult({
          blob,
          url,
          mimeType: finalMime,
          size: blob.size,
          durationSec: accumulatedMsRef.current / 1000,
          fileName: `screen-recording-${timestamp}.${ext}`,
        });
        setRecorderStatus("stopped");
      };

      recorder.start(1000);
      startElapsedTick();
      setRecorderStatus("recording");
    } catch (err: unknown) {
      stopElapsedTick();
      stopAllCapturedTracks();
      mediaRecorderRef.current = null;
      if (!isMountedRef.current || recorderSessionRef.current !== sessionId) return;

      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setRecorderNotice("Screen capture permission was canceled.");
      } else {
        logger.error("Screen capture failed", {
          toolId: "screen-media-studio",
          action: "startRecording",
          error: err,
        });
        setRecorderError(err instanceof Error ? err.message : "Could not start screen recording.");
      }
      setRecorderStatus("idle");
    }
  };

  const handlePauseRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    try {
      recorder.pause();
      stopElapsedTick();
      setRecorderStatus("paused");
    } catch (err) {
      logger.warn("Pause not supported by recorder", {
        toolId: "screen-media-studio",
        action: "pauseRecording",
        error: err,
      });
      setRecorderError("This browser or codec does not support pausing mid-recording.");
    }
  };

  const handleResumeRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== "paused") return;
    try {
      recorder.resume();
      startElapsedTick();
      setRecorderStatus("recording");
    } catch (err) {
      logger.warn("Resume not supported by recorder", {
        toolId: "screen-media-studio",
        action: "resumeRecording",
        error: err,
      });
      setRecorderError("Could not resume recording in this browser.");
    }
  };

  const handleResetRecorder = () => {
    recorderSessionRef.current += 1;
    stopElapsedTick();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      try {
        recorder.stop();
      } catch {
        // Ignore reset stop error
      }
    }
    stopAllCapturedTracks();
    recordedChunksRef.current = [];
    accumulatedMsRef.current = 0;
    clearRecordedOutput();
    setRecorderError(null);
    setRecorderNotice(null);
    setRecorderMime("");
    setElapsedSec(0);
    setRecorderStatus("idle");
  };

  // ── Tab 2 actions: Video → GIF ──────────────────────────────────────────────
  const resetGifTab = useCallback(() => {
    gifAbortRef.current?.abort();
    gifAbortRef.current = null;
    releaseHiddenVideo();
    if (gifVideoUrlRef.current) {
      revokeUrl(gifVideoUrlRef.current);
      gifVideoUrlRef.current = null;
    }
    if (gifResultUrlRef.current) {
      revokeUrl(gifResultUrlRef.current);
      gifResultUrlRef.current = null;
    }
    setGifFile(null);
    setGifVideoUrl(null);
    setGifVideoMeta(null);
    setGifStartSec(0);
    setGifDurationSec(5);
    setGifStatus("idle");
    setGifProgress(0);
    setGifStage("");
    setGifError(null);
    setGifResult(null);
  }, [releaseHiddenVideo, revokeUrl]);

  const handleGifFileSelect = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (file.type && !file.type.startsWith("video/")) {
      setGifError("Please choose a video file (MP4, WebM, MOV, etc.).");
      return;
    }
    resetGifTab();
    const url = createUrl(file);
    gifVideoUrlRef.current = url;
    setGifFile(file);
    setGifVideoUrl(url);
  };

  const handleGifCancel = () => {
    gifAbortRef.current?.abort();
    gifAbortRef.current = null;
    releaseHiddenVideo();
    setGifStatus("idle");
    setGifProgress(0);
    setGifStage("Canceled.");
  };

  const handleGenerateGif = async () => {
    if (!gifFile || !gifVideoUrl) return;

    gifAbortRef.current?.abort();
    const controller = new AbortController();
    gifAbortRef.current = controller;
    const { signal } = controller;

    if (gifResultUrlRef.current) {
      revokeUrl(gifResultUrlRef.current);
      gifResultUrlRef.current = null;
    }
    setGifResult(null);
    setGifError(null);
    setGifStatus("processing");
    setGifProgress(2);
    setGifStage("Loading video metadata...");

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    gifHiddenVideoRef.current = video;

    try {
      video.src = gifVideoUrl;
      video.load();
      await waitForVideoEvent(video, "loadedmetadata", signal);

      const srcDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const srcW = video.videoWidth;
      const srcH = video.videoHeight;

      if (!srcW || !srcH) {
        throw new Error("Video dimensions could not be read. Ensure the codec is supported by your browser.");
      }

      const clampedFps = Math.max(2, Math.min(12, Math.round(gifFps)));
      const clampedMaxW = Math.max(240, Math.min(640, Math.round(gifMaxWidth)));
      const clampedStart =
        srcDuration > 0 ? Math.max(0, Math.min(gifStartSec, Math.max(0, srcDuration - 0.1))) : Math.max(0, gifStartSec);
      const requestedDuration = Math.max(1, Math.min(15, gifDurationSec));
      const availableDuration = srcDuration > 0 ? Math.max(0.2, srcDuration - clampedStart) : requestedDuration;
      const effectiveDuration = Math.min(requestedDuration, availableDuration);

      const { width: targetW, height: targetH } = computeScaledDimensions(srcW, srcH, clampedMaxW);
      const frameCount = Math.max(2, Math.round(effectiveDuration * clampedFps));
      const stepSec = frameCount > 1 ? effectiveDuration / frameCount : 0;

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        throw new Error("Could not acquire 2D canvas context.");
      }

      const frameBuffers: ArrayBuffer[] = [];
      const expectedByteLen = targetW * targetH * 4;

      for (let i = 0; i < frameCount; i++) {
        if (signal.aborted) throw makeAbortError();
        const rawTime = clampedStart + i * stepSec;
        const targetTime =
          srcDuration > 0.02 ? Math.min(Math.max(0, rawTime), srcDuration - 0.01) : Math.max(0, rawTime);

        if (isMountedRef.current) {
          setGifStage(`Extracting frame ${i + 1} of ${frameCount}...`);
          setGifProgress(5 + (i / frameCount) * 40);
        }

        if (Math.abs(video.currentTime - targetTime) >= 0.001 || video.readyState < 2) {
          const seekPromise = waitForVideoEvent(video, "seeked", signal);
          video.currentTime = targetTime;
          await seekPromise;
        }

        if (signal.aborted) throw makeAbortError();

        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const imageData = ctx.getImageData(0, 0, targetW, targetH);
        const buf =
          imageData.data.byteOffset === 0 && imageData.data.byteLength === expectedByteLen
            ? imageData.data.buffer
            : imageData.data.slice().buffer;
        frameBuffers.push(buf);

        await waitForYield();
      }

      releaseHiddenVideo();

      if (signal.aborted) throw makeAbortError();
      if (isMountedRef.current) {
        setGifStage("Quantizing palette and encoding GIF in worker...");
        setGifProgress(48);
      }

      const delayMs = Math.max(20, Math.round(1000 / clampedFps));
      const gifBytes = await workerManager.createGif(
        frameBuffers,
        targetW,
        targetH,
        delayMs,
        (p) => {
          if (!isMountedRef.current) return;
          const pct = Number.isFinite(p.percent) ? Math.max(0, Math.min(100, p.percent)) : 0;
          setGifProgress(48 + pct * 0.52);
        },
        signal
      );

      if (signal.aborted || !isMountedRef.current) return;

      const blob = new Blob([new Uint8Array(gifBytes)], { type: "image/gif" });
      const url = createUrl(blob);
      gifResultUrlRef.current = url;
      setGifResult({
        blob,
        url,
        size: blob.size,
        width: targetW,
        height: targetH,
        frameCount,
        fileName: `${baseFileName(gifFile.name, "clip")}.gif`,
      });
      setGifStatus("complete");
      setGifProgress(100);
      setGifStage("GIF ready.");
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      logger.error("Video to GIF conversion failed", {
        toolId: "screen-media-studio",
        action: "generateGif",
        error: err,
      });
      if (isMountedRef.current) {
        setGifError(err instanceof Error ? err.message : "Failed to convert video clip to GIF.");
        setGifStatus("error");
        setGifStage("");
      }
    } finally {
      if (gifAbortRef.current === controller) {
        gifAbortRef.current = null;
      }
      releaseHiddenVideo();
    }
  };

  // ── Tab 3 actions: Extract Audio ────────────────────────────────────────────
  const resetAudioTab = useCallback(() => {
    audioAbortRef.current?.abort();
    audioAbortRef.current = null;
    closeActiveAudioCtx();
    if (audioResultUrlRef.current) {
      revokeUrl(audioResultUrlRef.current);
      audioResultUrlRef.current = null;
    }
    setAudioFile(null);
    setAudioStatus("idle");
    setAudioProgress(0);
    setAudioStage("");
    setAudioError(null);
    setAudioNotice(null);
    setAudioResult(null);
  }, [closeActiveAudioCtx, revokeUrl]);

  const handleAudioFileSelect = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (file.type && !file.type.startsWith("video/") && !file.type.startsWith("audio/")) {
      setAudioError("Please select a video or audio file.");
      return;
    }
    resetAudioTab();
    setAudioFile(file);
  };

  const handleAudioCancel = () => {
    audioAbortRef.current?.abort();
    audioAbortRef.current = null;
    closeActiveAudioCtx();
    setAudioStatus("idle");
    setAudioProgress(0);
    setAudioStage("Canceled.");
  };

  const handleExtractAudio = async () => {
    if (!audioFile) return;

    audioAbortRef.current?.abort();
    const controller = new AbortController();
    audioAbortRef.current = controller;
    const { signal } = controller;

    if (audioResultUrlRef.current) {
      revokeUrl(audioResultUrlRef.current);
      audioResultUrlRef.current = null;
    }
    setAudioResult(null);
    setAudioError(null);
    setAudioNotice(null);
    setAudioStatus("processing");
    setAudioProgress(5);
    setAudioStage("Reading media file...");

    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) {
      setAudioError("Web Audio API is not supported in this browser.");
      setAudioStatus("error");
      return;
    }

    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    try {
      const arrayBuffer = await audioFile.arrayBuffer();
      if (signal.aborted) throw makeAbortError();

      if (isMountedRef.current) {
        setAudioProgress(20);
        setAudioStage("Decoding audio track in browser...");
      }

      const decoded = await ctx.decodeAudioData(arrayBuffer);
      if (signal.aborted) throw makeAbortError();

      if (decoded.numberOfChannels === 0 || decoded.length === 0) {
        throw new Error("No audio samples were found in this file.");
      }

      const sampleRate = decoded.sampleRate;
      const channelCount = decoded.numberOfChannels;
      const durationSec = decoded.duration;
      let outputBlob: Blob;

      if (audioFormat === "wav") {
        if (isMountedRef.current) {
          setAudioProgress(40);
          setAudioStage("Encoding lossless 16-bit PCM WAV in worker...");
        }
        // Slice each channel into its own standalone buffer before worker transfer
        const channels: Float32Array[] = [];
        for (let i = 0; i < channelCount; i++) {
          channels.push(decoded.getChannelData(i).slice());
        }
        const wavBytes = await workerManager.encodeWav(
          channels,
          sampleRate,
          (p) => {
            if (!isMountedRef.current) return;
            const pct = Number.isFinite(p.percent) ? Math.max(0, Math.min(100, p.percent)) : 0;
            setAudioProgress(40 + pct * 0.6);
          },
          signal
        );
        outputBlob = new Blob([new Uint8Array(wavBytes)], { type: "audio/wav" });
      } else {
        if (channelCount > 2 && isMountedRef.current) {
          setAudioNotice(
            `Source contains ${channelCount} channels; MP3 export via lamejs uses the first 2 channels (L/R).`
          );
        }
        if (isMountedRef.current) {
          setAudioProgress(40);
          setAudioStage("Encoding 128 kbps MP3 with lamejs in worker...");
        }
        // Slice channels so transferred ArrayBuffers cannot detach AudioBuffer storage
        const left = decoded.getChannelData(0).slice();
        const right = channelCount > 1 ? decoded.getChannelData(1).slice() : null;
        const mp3Bytes = await workerManager.encodeMp3(
          left,
          right,
          sampleRate,
          (p) => {
            if (!isMountedRef.current) return;
            const pct = Number.isFinite(p.percent) ? Math.max(0, Math.min(100, p.percent)) : 0;
            setAudioProgress(40 + pct * 0.6);
          },
          signal
        );
        outputBlob = new Blob([new Uint8Array(mp3Bytes)], { type: "audio/mpeg" });
      }

      if (signal.aborted || !isMountedRef.current) return;

      const url = createUrl(outputBlob);
      audioResultUrlRef.current = url;
      setAudioResult({
        blob: outputBlob,
        url,
        size: outputBlob.size,
        format: audioFormat,
        sampleRate,
        channelCount: audioFormat === "mp3" ? Math.min(2, channelCount) : channelCount,
        durationSec,
        fileName: `${baseFileName(audioFile.name, "extracted-audio")}.${audioFormat}`,
      });
      setAudioStatus("complete");
      setAudioProgress(100);
      setAudioStage("Audio extraction complete.");
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      logger.error("Audio extraction failed", {
        toolId: "screen-media-studio",
        action: "extractAudio",
        error: err,
      });
      if (isMountedRef.current) {
        setAudioError(
          err instanceof Error
            ? `${err.message} Note: container/codec support depends on your browser.`
            : "Could not decode or extract audio from this file."
        );
        setAudioStatus("error");
        setAudioStage("");
      }
    } finally {
      if (audioAbortRef.current === controller) {
        audioAbortRef.current = null;
      }
      if (audioCtxRef.current === ctx) {
        closeActiveAudioCtx();
      } else if (ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
    }
  };

  const estimatedGifFrames = (() => {
    const startMax = gifVideoMeta ? Math.max(0, gifVideoMeta.duration - 0.1) : gifStartSec;
    const clampedStart = Math.max(0, Math.min(gifStartSec, startMax));
    const available = gifVideoMeta ? Math.max(0.2, gifVideoMeta.duration - clampedStart) : gifDurationSec;
    const dur = Math.min(Math.max(1, Math.min(15, gifDurationSec)), available);
    return Math.max(2, Math.round(dur * Math.max(2, Math.min(12, Math.round(gifFps)))));
  })();

  const estimatedGifDims = gifVideoMeta
    ? computeScaledDimensions(gifVideoMeta.width, gifVideoMeta.height, Math.max(240, Math.min(640, gifMaxWidth)))
    : null;

  const isCapturing = recorderStatus === "recording" || recorderStatus === "paused";

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Studio Tab Bar */}
      <div
        role="tablist"
        aria-label="Screen Media Studio modes"
        className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-surface border border-border min-w-0 max-w-full"
      >
        {STUDIO_TABS.map((item, idx) => {
          const Icon = item.icon;
          const isSelected = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(item.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`min-h-11 py-1.5 px-1.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold flex flex-col min-[380px]:flex-row items-center justify-center gap-0.5 min-[380px]:gap-1.5 sm:gap-2 transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                isSelected
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-text-2 hover:bg-surface-elevated hover:text-text"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span className="hidden sm:inline truncate">{item.label}</span>
              <span className="sm:hidden whitespace-nowrap">{item.shortLabel}</span>
              {item.id === "recorder" && isCapturing && (
                <span
                  aria-label="Recording active"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    recorderStatus === "recording" ? "bg-error animate-pulse" : "bg-warning"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* ── Panel 1: Screen Recorder ──────────────────────────────────────────── */}
      {activeTab === "recorder" && (
        <section
          id={`${baseId}-panel-recorder`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-recorder`}
          tabIndex={0}
          className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-text">Screen Recorder</h2>
            <p className="text-xs sm:text-sm text-text-3 leading-relaxed">
              Recording format depends on browser MediaRecorder codecs; WebM is standard on
              Chromium/Firefox. Screen capture requires HTTPS or localhost and explicit browser
              permission.
            </p>
          </div>

          {(!recorderSupported || !isSecureCtx) && (
            <div
              role="alert"
              className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs sm:text-sm text-text flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden={true} />
              <span>
                {!isSecureCtx
                  ? "Screen capture requires a secure context (HTTPS or localhost)."
                  : "This browser does not expose navigator.mediaDevices.getDisplayMedia and MediaRecorder."}
              </span>
            </div>
          )}

          {recorderError && (
            <div
              role="alert"
              className="rounded-xl border border-error/40 bg-error/10 p-3.5 text-xs sm:text-sm text-text flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden={true} />
              <span className="break-words min-w-0">{recorderError}</span>
            </div>
          )}

          {recorderNotice && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-border bg-bg p-3 text-xs sm:text-sm text-text-2 break-words"
            >
              {recorderNotice}
            </p>
          )}

          <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 min-w-0">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  aria-hidden={true}
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    recorderStatus === "recording"
                      ? "bg-error animate-pulse"
                      : recorderStatus === "paused"
                        ? "bg-warning"
                        : "bg-border"
                  }`}
                />
                <span role="status" aria-live="polite" className="text-xs font-bold uppercase tracking-wider text-text-2">
                  {recorderStatus === "idle" && "Ready"}
                  {recorderStatus === "requesting" && "Waiting for permission..."}
                  {recorderStatus === "recording" && "Recording"}
                  {recorderStatus === "paused" && "Paused"}
                  {recorderStatus === "stopped" && "Recording Complete"}
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-mono font-black tabular-nums text-text">
                {formatDuration(elapsedSec)}
              </p>
              {recorderMime && (
                <p className="text-xs font-mono text-text-3 break-all">
                  MIME: {recorderMime}
                </p>
              )}
            </div>

            <label
              htmlFor={`${baseId}-include-mic`}
              className="min-h-11 px-3.5 rounded-xl border border-border bg-surface flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-text cursor-pointer select-none shrink-0"
            >
              <input
                id={`${baseId}-include-mic`}
                type="checkbox"
                checked={includeMic}
                disabled={isCapturing || recorderStatus === "requesting"}
                onChange={(e) => setIncludeMic(e.target.checked)}
                className="w-4 h-4 accent-primary"
              />
              <Mic className="w-4 h-4 text-text-2 shrink-0" aria-hidden={true} />
              <span>Include microphone</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {!isCapturing ? (
              <button
                type="button"
                onClick={handleStartRecording}
                disabled={!recorderSupported || !isSecureCtx || recorderStatus === "requesting"}
                className="min-h-11 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {recorderStatus === "requesting" ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden={true} />
                ) : (
                  <Monitor className="w-4 h-4" aria-hidden={true} />
                )}
                <span>{recordedResult ? "Record Again" : "Start Recording"}</span>
              </button>
            ) : (
              <>
                {recorderStatus === "recording" ? (
                  <button
                    type="button"
                    onClick={handlePauseRecording}
                    className="min-h-11 px-4 rounded-xl border border-border bg-bg text-text text-sm font-bold flex items-center gap-2 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Pause className="w-4 h-4" aria-hidden={true} />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleResumeRecording}
                    className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Play className="w-4 h-4" aria-hidden={true} />
                    <span>Resume</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="min-h-11 px-4 rounded-xl bg-error text-white text-sm font-bold flex items-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Square className="w-4 h-4" aria-hidden={true} />
                  <span>Stop</span>
                </button>
              </>
            )}

            {(recordedResult || recorderError || recorderNotice) && !isCapturing && (
              <button
                type="button"
                onClick={handleResetRecorder}
                className="min-h-11 px-4 rounded-xl border border-border bg-bg text-text-2 text-sm font-semibold flex items-center gap-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <RotateCcw className="w-4 h-4" aria-hidden={true} />
                <span>Reset</span>
              </button>
            )}
          </div>

          {recordedResult && (
            <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-text truncate" title={recordedResult.fileName}>
                    {recordedResult.fileName}
                  </p>
                  <p className="text-xs text-text-3 font-mono tabular-nums break-words">
                    {formatBytes(recordedResult.size)} · {formatDuration(recordedResult.durationSec)} ·{" "}
                    {recordedResult.mimeType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => blobManager.download(recordedResult.blob, recordedResult.fileName)}
                  className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Download className="w-4 h-4" aria-hidden={true} />
                  <span>Download Video</span>
                </button>
              </div>
              <video
                controls
                playsInline
                src={recordedResult.url}
                aria-label="Recorded screen video preview"
                className="w-full max-h-96 rounded-xl bg-surface border border-border object-contain"
              />
            </div>
          )}
        </section>
      )}

      {/* ── Panel 2: Video → GIF ──────────────────────────────────────────────── */}
      {activeTab === "gif" && (
        <section
          id={`${baseId}-panel-gif`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-gif`}
          tabIndex={0}
          className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-text">Video to Animated GIF</h2>
            <p className="text-xs sm:text-sm text-text-3 leading-relaxed">
              Uses in-browser canvas seeking + gifenc (no ffmpeg.wasm); best for short clips (≤15s).
            </p>
          </div>

          {!gifFile ? (
            <DropZone
              accept="video/*"
              onFilesSelected={handleGifFileSelect}
              title="Drop a video clip for GIF conversion"
              description="MP4, WebM, MOV, or any browser-playable video. Processed locally."
              icon={<Film className="w-8 h-8 text-primary" aria-hidden={true} />}
              className="p-6 sm:p-10"
            />
          ) : (
            <div className="space-y-5 min-w-0">
              <div className="rounded-xl border border-border bg-bg p-3.5 flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text truncate" title={gifFile.name}>
                    {gifFile.name}
                  </p>
                  <p className="text-xs text-text-3 font-mono tabular-nums break-words">
                    {formatBytes(gifFile.size)}
                    {gifVideoMeta
                      ? ` · ${gifVideoMeta.width}×${gifVideoMeta.height} · ${gifVideoMeta.duration.toFixed(1)}s`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetGifTab}
                  aria-label="Clear selected video"
                  className="min-h-11 min-w-11 rounded-xl border border-border bg-surface text-text-2 hover:text-error flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <X className="w-4 h-4" aria-hidden={true} />
                </button>
              </div>

              {gifVideoUrl && (
                <video
                  controls
                  playsInline
                  muted
                  preload="metadata"
                  src={gifVideoUrl}
                  aria-label="Source video preview for GIF conversion"
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
                    setGifVideoMeta({
                      duration: dur,
                      width: v.videoWidth,
                      height: v.videoHeight,
                    });
                    if (dur > 0) {
                      setGifStartSec(0);
                      setGifDurationSec(Math.min(5, Math.max(1, Number(dur.toFixed(1)))));
                    }
                  }}
                  className="w-full max-h-72 rounded-xl bg-bg border border-border object-contain"
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
                <label htmlFor={`${baseId}-gif-start`} className="space-y-1.5 text-xs min-w-0">
                  <span className="font-semibold text-text-2">Start Time (s)</span>
                  <input
                    id={`${baseId}-gif-start`}
                    type="number"
                    min={0}
                    max={gifVideoMeta ? Math.max(0, Number((gifVideoMeta.duration - 0.1).toFixed(1))) : undefined}
                    step={0.1}
                    value={gifStartSec}
                    disabled={gifStatus === "processing"}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setGifStartSec(Number.isFinite(val) ? val : 0);
                    }}
                    onBlur={() => {
                      const maxStart = gifVideoMeta ? Math.max(0, Number((gifVideoMeta.duration - 0.1).toFixed(1))) : undefined;
                      setGifStartSec((prev) => {
                        const clamped = Math.max(0, Number.isFinite(prev) ? prev : 0);
                        return maxStart !== undefined ? Math.min(clamped, maxStart) : clamped;
                      });
                    }}
                    className="w-full min-h-11 px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                </label>

                <label htmlFor={`${baseId}-gif-duration`} className="space-y-1.5 text-xs min-w-0">
                  <span className="font-semibold text-text-2">Duration (1–15s)</span>
                  <input
                    id={`${baseId}-gif-duration`}
                    type="number"
                    min={1}
                    max={15}
                    step={0.5}
                    value={gifDurationSec}
                    disabled={gifStatus === "processing"}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setGifDurationSec(Number.isFinite(val) ? val : 5);
                    }}
                    onBlur={() => {
                      setGifDurationSec((prev) => Math.max(1, Math.min(15, Number.isFinite(prev) ? prev : 5)));
                    }}
                    className="w-full min-h-11 px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                </label>

                <label htmlFor={`${baseId}-gif-fps`} className="space-y-1.5 text-xs min-w-0">
                  <span className="font-semibold text-text-2">FPS (2–12)</span>
                  <input
                    id={`${baseId}-gif-fps`}
                    type="number"
                    min={2}
                    max={12}
                    step={1}
                    value={gifFps}
                    disabled={gifStatus === "processing"}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setGifFps(Number.isFinite(val) ? val : 6);
                    }}
                    onBlur={() => {
                      setGifFps((prev) => Math.max(2, Math.min(12, Number.isFinite(prev) ? Math.round(prev) : 6)));
                    }}
                    className="w-full min-h-11 px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                </label>

                <label htmlFor={`${baseId}-gif-width`} className="space-y-1.5 text-xs min-w-0">
                  <span className="font-semibold text-text-2">Max Width (240–640px)</span>
                  <input
                    id={`${baseId}-gif-width`}
                    type="number"
                    min={240}
                    max={640}
                    step={20}
                    value={gifMaxWidth}
                    disabled={gifStatus === "processing"}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setGifMaxWidth(Number.isFinite(val) ? val : 420);
                    }}
                    onBlur={() => {
                      setGifMaxWidth((prev) => Math.max(240, Math.min(640, Number.isFinite(prev) ? Math.round(prev) : 420)));
                    }}
                    className="w-full min-h-11 px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                </label>
              </div>

              <p className="text-xs text-text-3 font-mono tabular-nums break-words">
                Estimated: ~{estimatedGifFrames} frames
                {estimatedGifDims ? ` at ${estimatedGifDims.width}×${estimatedGifDims.height}px` : ""}
              </p>

              <div className="flex flex-wrap gap-2.5">
                {gifStatus !== "processing" ? (
                  <button
                    type="button"
                    onClick={handleGenerateGif}
                    className="min-h-11 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Film className="w-4 h-4" aria-hidden={true} />
                    <span>Convert to GIF</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGifCancel}
                    className="min-h-11 px-5 rounded-xl border border-border bg-bg text-text text-sm font-bold flex items-center justify-center gap-2 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <X className="w-4 h-4" aria-hidden={true} />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              {(gifStatus === "processing" || gifStage) && (
                <div className="space-y-2" role="status" aria-live="polite">
                  <div className="flex items-center justify-between gap-2 text-xs text-text-2">
                    <span className="truncate">{gifStage}</span>
                    {gifStatus === "processing" && (
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        {Math.round(gifProgress)}%
                      </span>
                    )}
                  </div>
                  {gifStatus === "processing" && (
                    <progress
                      value={Math.round(gifProgress)}
                      max={100}
                      aria-label="GIF conversion progress"
                      className="w-full h-2.5 rounded-full overflow-hidden bg-bg [&::-webkit-progress-bar]:bg-bg [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                    />
                  )}
                </div>
              )}

              {gifError && (
                <div
                  role="alert"
                  className="rounded-xl border border-error/40 bg-error/10 p-3.5 text-xs sm:text-sm text-text flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden={true} />
                  <span className="break-words min-w-0">{gifError}</span>
                </div>
              )}

              {gifResult && (
                <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-5 space-y-4 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-text truncate" title={gifResult.fileName}>
                        {gifResult.fileName}
                      </p>
                      <p className="text-xs text-text-3 font-mono tabular-nums break-words">
                        {formatBytes(gifResult.size)} · {gifResult.width}×{gifResult.height}px ·{" "}
                        {gifResult.frameCount} frames
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => blobManager.download(gifResult.blob, gifResult.fileName)}
                      className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Download className="w-4 h-4" aria-hidden={true} />
                      <span>Download GIF</span>
                    </button>
                  </div>
                  <div className="flex justify-center rounded-xl border border-border bg-surface p-2 overflow-hidden">
                    <img
                      src={gifResult.url}
                      alt={`Animated GIF preview generated from ${gifFile.name}`}
                      className="max-w-full max-h-96 rounded-lg object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Panel 3: Extract Audio ────────────────────────────────────────────── */}
      {activeTab === "audio" && (
        <section
          id={`${baseId}-panel-audio`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-audio`}
          tabIndex={0}
          className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-text">Extract Audio from Video or Audio</h2>
            <p className="text-xs sm:text-sm text-text-3 leading-relaxed">
              Uses browser built-in container demuxing via AudioContext.decodeAudioData — codec
              support depends on your browser and buffers decoded audio in memory.
            </p>
          </div>

          {!audioFile ? (
            <DropZone
              accept="video/*,audio/*"
              onFilesSelected={handleAudioFileSelect}
              title="Drop a video or audio file to extract audio"
              description="Export lossless 16-bit PCM WAV or 128 kbps MP3 (lamejs) locally."
              icon={<AudioLines className="w-8 h-8 text-primary" aria-hidden={true} />}
              className="p-6 sm:p-10"
            />
          ) : (
            <div className="space-y-5 min-w-0">
              <div className="rounded-xl border border-border bg-bg p-3.5 flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text truncate" title={audioFile.name}>
                    {audioFile.name}
                  </p>
                  <p className="text-xs text-text-3 font-mono tabular-nums">
                    {formatBytes(audioFile.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetAudioTab}
                  aria-label="Clear selected media file"
                  className="min-h-11 min-w-11 rounded-xl border border-border bg-surface text-text-2 hover:text-error flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <X className="w-4 h-4" aria-hidden={true} />
                </button>
              </div>

              <fieldset className="space-y-2 min-w-0" disabled={audioStatus === "processing"}>
                <legend className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Output Format
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    htmlFor={`${baseId}-fmt-wav`}
                    className={`min-h-11 p-3.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-colors ${
                      audioFormat === "wav"
                        ? "border-primary bg-primary/10 text-text"
                        : "border-border bg-bg text-text-2 hover:bg-surface-elevated"
                    }`}
                  >
                    <input
                      id={`${baseId}-fmt-wav`}
                      type="radio"
                      name={`${baseId}-audio-format`}
                      value="wav"
                      checked={audioFormat === "wav"}
                      onChange={() => setAudioFormat("wav")}
                      className="mt-1 accent-primary"
                    />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-text">WAV (Lossless PCM)</span>
                      <span className="block text-xs text-text-3">
                        16-bit signed RIFF/WAVE. Exact sample quality, larger file size.
                      </span>
                    </div>
                  </label>

                  <label
                    htmlFor={`${baseId}-fmt-mp3`}
                    className={`min-h-11 p-3.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-colors ${
                      audioFormat === "mp3"
                        ? "border-primary bg-primary/10 text-text"
                        : "border-border bg-bg text-text-2 hover:bg-surface-elevated"
                    }`}
                  >
                    <input
                      id={`${baseId}-fmt-mp3`}
                      type="radio"
                      name={`${baseId}-audio-format`}
                      value="mp3"
                      checked={audioFormat === "mp3"}
                      onChange={() => setAudioFormat("mp3")}
                      className="mt-1 accent-primary"
                    />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-text">MP3 (lamejs)</span>
                      <span className="block text-xs text-text-3">
                        128 kbps MPEG-1 Layer III encoded in a Web Worker. Compact file size.
                      </span>
                    </div>
                  </label>
                </div>
              </fieldset>

              <div className="flex flex-wrap gap-2.5">
                {audioStatus !== "processing" ? (
                  <button
                    type="button"
                    onClick={handleExtractAudio}
                    className="min-h-11 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <AudioLines className="w-4 h-4" aria-hidden={true} />
                    <span>Extract {audioFormat.toUpperCase()}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleAudioCancel}
                    className="min-h-11 px-5 rounded-xl border border-border bg-bg text-text text-sm font-bold flex items-center justify-center gap-2 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <X className="w-4 h-4" aria-hidden={true} />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              {(audioStatus === "processing" || audioStage) && (
                <div className="space-y-2" role="status" aria-live="polite">
                  <div className="flex items-center justify-between gap-2 text-xs text-text-2">
                    <span className="truncate">{audioStage}</span>
                    {audioStatus === "processing" && (
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        {Math.round(audioProgress)}%
                      </span>
                    )}
                  </div>
                  {audioStatus === "processing" && (
                    <progress
                      value={Math.round(audioProgress)}
                      max={100}
                      aria-label="Audio extraction progress"
                      className="w-full h-2.5 rounded-full overflow-hidden bg-bg [&::-webkit-progress-bar]:bg-bg [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                    />
                  )}
                </div>
              )}

              {audioNotice && (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-border bg-bg p-3 text-xs sm:text-sm text-text-2 break-words"
                >
                  {audioNotice}
                </p>
              )}

              {audioError && (
                <div
                  role="alert"
                  className="rounded-xl border border-error/40 bg-error/10 p-3.5 text-xs sm:text-sm text-text flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden={true} />
                  <span className="break-words min-w-0">{audioError}</span>
                </div>
              )}

              {audioResult && (
                <div className="rounded-2xl border border-border bg-bg p-3.5 sm:p-5 space-y-4 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-text truncate" title={audioResult.fileName}>
                        {audioResult.fileName}
                      </p>
                      <p className="text-xs text-text-3 font-mono tabular-nums break-words">
                        {formatBytes(audioResult.size)} · {formatDuration(audioResult.durationSec)} ·{" "}
                        {audioResult.sampleRate} Hz · {audioResult.channelCount} ch ·{" "}
                        {audioResult.format.toUpperCase()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => blobManager.download(audioResult.blob, audioResult.fileName)}
                      className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Download className="w-4 h-4" aria-hidden={true} />
                      <span>Download {audioResult.format.toUpperCase()}</span>
                    </button>
                  </div>
                  <audio
                    controls
                    src={audioResult.url}
                    aria-label="Extracted audio preview player"
                    className="w-full"
                  />
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
