"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { AudioWaveform, Download, Loader2, Scissors, Volume2, RotateCcw, Plus, X, Trash2 } from "lucide-react";
import { DropZone } from "@/components/ui/DropZone";
import { EngineLoader } from "@/components/system/EngineLoader";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { logger } from "@/src/lib/logger";
import {
  applyFade,
  applyGain,
  audioToWavBlob,
  convertChannels,
  detectSilenceRanges,
  inspectAudioMetadata,
  joinAudio,
  normalizeAudioPeak,
  removeSilence,
  reverseAudio,
  trimAudio,
  type AudioChannelsData,
  type AudioMetadata,
  type SilenceRange,
} from "@/src/lib/audio-engine";

type AudioOpTab = "trim" | "levels" | "fade" | "silence" | "channels" | "join";

const WAVEFORM_BARS = 160;

function computeWaveformPeaks(data: AudioChannelsData, barCount: number): number[] {
  const first = data.channels[0];
  if (!first || first.length === 0) return [];
  const step = Math.max(1, Math.floor(first.length / barCount));
  const peaks: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const start = i * step;
    if (start >= first.length) break;
    const end = Math.min(first.length, start + step);
    let maxAbs = 0;
    for (const ch of data.channels) {
      for (let s = start; s < end; s += Math.max(1, Math.floor(step / 64))) {
        const v = Math.abs(ch[s] ?? 0);
        if (v > maxAbs) maxAbs = v;
      }
    }
    peaks.push(Math.min(1, maxAbs));
  }
  return peaks;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec)) return "—";
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2).padStart(5, "0");
  return `${m}:${s}`;
}

function formatDb(db: number): string {
  if (db === -Infinity) return "-∞ dBFS";
  if (!Number.isFinite(db)) return "—";
  return `${db.toFixed(1)} dBFS`;
}

async function decodeMediaFile(file: File, signal: AbortSignal): Promise<AudioChannelsData> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Web Audio API is unavailable in this browser.");
  }
  const ctx = new AudioCtx();
  try {
    const buffer = await file.arrayBuffer();
    if (signal.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }
    const decoded = await ctx.decodeAudioData(buffer);
    const channels: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      channels.push(decoded.getChannelData(c).slice());
    }
    return { sampleRate: decoded.sampleRate, channels };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export default function AudioStudioClient() {
  const [fileName, setFileName] = useState("");
  const [originalData, setOriginalData] = useState<AudioChannelsData | null>(null);
  const [workingData, setWorkingData] = useState<AudioChannelsData | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [tab, setTab] = useState<AudioOpTab>("trim");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Operation parameters
  const [trimStart, setTrimStart] = useState("0");
  const [trimEnd, setTrimEnd] = useState("0");
  const [gainMult, setGainMult] = useState("1.0");
  const [normDb, setNormDb] = useState("-1");
  const [fadeInSec, setFadeInSec] = useState("0.5");
  const [fadeOutSec, setFadeOutSec] = useState("0.5");
  const [silenceDb, setSilenceDb] = useState("-40");
  const [silenceMinSec, setSilenceMinSec] = useState("0.3");
  const [silencePadSec, setSilencePadSec] = useState("0.05");
  const [detectedSilences, setDetectedSilences] = useState<SilenceRange[] | null>(null);

  const { createUrl, revokeUrl } = useObjectUrlManager();
  const abortRef = useRef<AbortController | null>(null);
  const joinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const checkInit = useCallback(() => {
    if (typeof window === "undefined") return false;
    return Boolean(
      window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    );
  }, []);

  const metadata: AudioMetadata | null = useMemo(() => {
    if (!workingData) return null;
    try {
      return inspectAudioMetadata(workingData);
    } catch {
      return null;
    }
  }, [workingData]);

  const peaks = useMemo(() => {
    if (!workingData) return [];
    return computeWaveformPeaks(workingData, WAVEFORM_BARS);
  }, [workingData]);

  const updateWorkingAudio = useCallback(
    (next: AudioChannelsData, message: string) => {
      setWorkingData(next);
      setDetectedSilences(null);
      const blob = audioToWavBlob(next);
      if (previewUrl) revokeUrl(previewUrl);
      setPreviewUrl(createUrl(blob));
      const meta = inspectAudioMetadata(next);
      setTrimStart("0");
      setTrimEnd(meta.durationSec.toFixed(2));
      setStatusMsg(message);
    },
    [createUrl, previewUrl, revokeUrl]
  );

  const handleLoadFiles = useCallback(
    async (files: File[]) => {
      const f = files[0];
      if (!f) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setBusy(true);
      setError("");
      setStatusMsg("Decoding audio...");
      try {
        const decoded = await decodeMediaFile(f, controller.signal);
        if (controller.signal.aborted) return;
        setFileName(f.name);
        setOriginalData(decoded);
        updateWorkingAudio(decoded, `Loaded ${f.name}`);
      } catch (e: unknown) {
        if (e instanceof Error && e.name === "AbortError") return;
        logger.error("Audio decode failed", { toolId: "audio-studio", action: "decode", error: e });
        setError(
          e instanceof Error
            ? `Unable to decode audio: ${e.message}. Ensure the file uses a browser-supported codec (WAV, MP3, OGG, M4A, WebM).`
            : "Unable to decode audio file."
        );
        setStatusMsg("");
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setBusy(false);
      }
    },
    [updateWorkingAudio]
  );

  const runTransform = useCallback(
    (actionName: string, fn: (data: AudioChannelsData) => AudioChannelsData, message: string) => {
      if (!workingData) return;
      setError("");
      try {
        const next = fn(workingData);
        updateWorkingAudio(next, message);
      } catch (e: unknown) {
        logger.error("Audio transform failed", { toolId: "audio-studio", action: actionName, error: e });
        setError(e instanceof Error ? e.message : "Audio operation failed.");
      }
    },
    [updateWorkingAudio, workingData]
  );

  const handleDetectSilence = useCallback(() => {
    if (!workingData) return;
    setError("");
    try {
      const ranges = detectSilenceRanges(
        workingData,
        parseFloat(silenceDb),
        parseFloat(silenceMinSec)
      );
      setDetectedSilences(ranges);
      const totalSilent = ranges.reduce((sum, r) => sum + r.durationSec, 0);
      setStatusMsg(`Found ${ranges.length} silent region(s) totaling ${totalSilent.toFixed(2)}s.`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Silence detection failed.");
    }
  }, [silenceDb, silenceMinSec, workingData]);

  const handleJoinFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const extra = e.target.files?.[0];
      if (joinInputRef.current) joinInputRef.current.value = "";
      if (!extra || !workingData) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setBusy(true);
      setError("");
      setStatusMsg("Decoding clip to append...");
      try {
        const extraData = await decodeMediaFile(extra, controller.signal);
        if (controller.signal.aborted) return;
        const joined = joinAudio([workingData, extraData]);
        updateWorkingAudio(joined, `Appended ${extra.name}.`);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        logger.error("Audio join failed", { toolId: "audio-studio", action: "join", error: err });
        setError(err instanceof Error ? err.message : "Failed to join audio clips.");
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setBusy(false);
      }
    },
    [updateWorkingAudio, workingData]
  );

  const handleReset = useCallback(() => {
    if (!originalData) return;
    setError("");
    updateWorkingAudio(originalData, "Reverted to original decoded audio.");
  }, [originalData, updateWorkingAudio]);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    if (previewUrl) revokeUrl(previewUrl);
    setOriginalData(null);
    setWorkingData(null);
    setFileName("");
    setPreviewUrl("");
    setDetectedSilences(null);
    setError("");
    setStatusMsg("");
  }, [previewUrl, revokeUrl]);

  const outputName = `${(fileName || "audio").replace(/\.[^.]+$/, "")}-edited.wav`;

  const TABS: { id: AudioOpTab; label: string }[] = [
    { id: "trim", label: "Trim" },
    { id: "levels", label: "Gain / Normalize" },
    { id: "fade", label: "Fade" },
    { id: "silence", label: "Silence" },
    { id: "channels", label: "Channels / Reverse" },
    { id: "join", label: "Join Clips" },
  ];

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <EngineLoader
        checkInit={checkInit}
        loadingMessage="Preparing Web Audio studio..."
        errorMessage="Web Audio API is not supported in this browser."
      >
        {!workingData ? (
          <DropZone
            onFilesSelected={handleLoadFiles}
            accept="audio/*,video/*"
            title={busy ? "Decoding audio..." : "Drop an audio (or video) file to edit locally"}
            description="Supports WAV, MP3, OGG, M4A, FLAC, and extracting audio tracks from browser-supported video files. Zero uploads."
            icon={
              busy ? (
                <Loader2 className="w-8 h-8 text-primary animate-spin" aria-hidden="true" />
              ) : (
                <AudioWaveform className="w-8 h-8 text-primary" aria-hidden="true" />
              )
            }
          />
        ) : (
          <div className="space-y-6 min-w-0 max-w-full">
            {/* File Header + Actions */}
            <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-text truncate" title={fileName}>
                  {fileName}
                </p>
                {statusMsg && (
                  <p role="status" aria-live="polite" className="text-xs text-text-3 mt-0.5">
                    {statusMsg}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] px-3 rounded-xl border border-border bg-bg text-text-2 text-xs font-semibold flex items-center gap-1.5 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
                {previewUrl && (
                  <a
                    href={previewUrl}
                    download={outputName}
                    className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center gap-1.5 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Export WAV</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Close audio file"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-border bg-bg text-text-3 hover:text-error flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Metadata Grid */}
            {metadata && (
              <dl className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {[
                  { k: "Duration", v: formatSec(metadata.durationSec) },
                  { k: "Sample Rate", v: `${metadata.sampleRate} Hz` },
                  { k: "Channels", v: metadata.channelCount === 1 ? "Mono (1)" : metadata.channelCount === 2 ? "Stereo (2)" : `${metadata.channelCount} ch` },
                  { k: "Peak", v: formatDb(metadata.peakDbFs) },
                  { k: "RMS", v: formatDb(metadata.rmsDbFs) },
                  { k: "Clipped", v: String(metadata.clippingSamples) },
                ].map((item) => (
                  <div key={item.k} className="bg-surface border border-border rounded-xl p-3">
                    <dt className="text-[11px] uppercase tracking-wider text-text-3 font-semibold">{item.k}</dt>
                    <dd className="text-sm font-mono font-bold text-text mt-0.5 tabular-nums">{item.v}</dd>
                  </div>
                ))}
              </dl>
            )}

            {/* Waveform & Audio Player */}
            <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${WAVEFORM_BARS} 64`}
                  className="w-full h-24 bg-bg border border-border rounded-xl p-1"
                  role="img"
                  aria-label="Peak-envelope audio waveform preview"
                >
                  {peaks.map((amp, i) => {
                    const h = Math.max(1, amp * 58);
                    return (
                      <rect
                        key={i}
                        x={i}
                        y={32 - h / 2}
                        width={0.75}
                        height={h}
                        className="fill-primary/85"
                      />
                    );
                  })}
                </svg>
              </div>
              {previewUrl && (
                <audio controls src={previewUrl} className="w-full" aria-label="Edited audio preview player" />
              )}
            </div>

            {/* Operation Tabs */}
            <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Audio operations">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      tab === t.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-bg text-text-2 border-border hover:bg-surface-elevated"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "trim" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <label className="text-xs space-y-1">
                    <span className="font-semibold text-text-2">Start (seconds)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={trimStart}
                      onChange={(e) => setTrimStart(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="font-semibold text-text-2">End (seconds)</span>
                    <input
                      type="number"
                      min={0.1}
                      step={0.1}
                      value={trimEnd}
                      onChange={(e) => setTrimEnd(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      runTransform(
                        "trim",
                        (d) => trimAudio(d, parseFloat(trimStart), parseFloat(trimEnd)),
                        `Trimmed to ${trimStart}s – ${trimEnd}s.`
                      )
                    }
                    className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Scissors className="w-4 h-4" aria-hidden="true" />
                    <span>Apply Trim</span>
                  </button>
                </div>
              )}

              {tab === "levels" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-bg border border-border rounded-xl p-4 space-y-3">
                    <label className="text-xs space-y-1 block">
                      <span className="font-semibold text-text-2">Linear Gain Multiplier (e.g. 0.5 = half, 2 = double)</span>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.1}
                        value={gainMult}
                        onChange={(e) => setGainMult(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-surface border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        runTransform("gain", (d) => applyGain(d, parseFloat(gainMult)), `Applied ${gainMult}× gain.`)
                      }
                      className="min-h-[44px] w-full rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span>Apply Gain</span>
                    </button>
                  </div>
                  <div className="bg-bg border border-border rounded-xl p-4 space-y-3">
                    <label className="text-xs space-y-1 block">
                      <span className="font-semibold text-text-2">Peak Normalize Target (dBFS ≤ 0; not LUFS)</span>
                      <input
                        type="number"
                        min={-60}
                        max={0}
                        step={0.5}
                        value={normDb}
                        onChange={(e) => setNormDb(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-surface border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        runTransform(
                          "normalize",
                          (d) => normalizeAudioPeak(d, parseFloat(normDb)),
                          `Peak-normalized to ${normDb} dBFS.`
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl bg-primary text-primary-foreground text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Peak Normalize
                    </button>
                  </div>
                </div>
              )}

              {tab === "fade" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <label className="text-xs space-y-1">
                    <span className="font-semibold text-text-2">Fade In (seconds)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={fadeInSec}
                      onChange={(e) => setFadeInSec(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="font-semibold text-text-2">Fade Out (seconds)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={fadeOutSec}
                      onChange={(e) => setFadeOutSec(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      runTransform(
                        "fade",
                        (d) => applyFade(d, parseFloat(fadeInSec), parseFloat(fadeOutSec)),
                        `Applied ${fadeInSec}s fade-in / ${fadeOutSec}s fade-out.`
                      )
                    }
                    className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Apply Fades
                  </button>
                </div>
              )}

              {tab === "silence" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="text-xs space-y-1">
                      <span className="font-semibold text-text-2">Threshold (dBFS ≤ 0)</span>
                      <input
                        type="number"
                        min={-120}
                        max={0}
                        step={1}
                        value={silenceDb}
                        onChange={(e) => setSilenceDb(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                    </label>
                    <label className="text-xs space-y-1">
                      <span className="font-semibold text-text-2">Min Silence (s)</span>
                      <input
                        type="number"
                        min={0.05}
                        step={0.05}
                        value={silenceMinSec}
                        onChange={(e) => setSilenceMinSec(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                    </label>
                    <label className="text-xs space-y-1">
                      <span className="font-semibold text-text-2">Edge Pad (s)</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={silencePadSec}
                        onChange={(e) => setSilencePadSec(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDetectSilence}
                      className="min-h-[44px] px-4 rounded-xl border border-border bg-bg text-text text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Detect Silence
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runTransform(
                          "remove-silence",
                          (d) => removeSilence(d, parseFloat(silenceDb), parseFloat(silenceMinSec), parseFloat(silencePadSec)),
                          "Removed detected silent regions."
                        )
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Remove Silence</span>
                    </button>
                  </div>
                  {detectedSilences && detectedSilences.length > 0 && (
                    <div className="max-h-40 overflow-y-auto overflow-x-auto border border-border rounded-xl bg-bg">
                      <table className="w-full text-xs font-mono">
                        <thead className="bg-surface border-b border-border text-text-3">
                          <tr>
                            <th className="text-left p-2">Start</th>
                            <th className="text-left p-2">End</th>
                            <th className="text-left p-2">Duration</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detectedSilences.slice(0, 50).map((r, i) => (
                            <tr key={i} className="border-b border-border/50 last:border-0">
                              <td className="p-2">{formatSec(r.startSec)}</td>
                              <td className="p-2">{formatSec(r.endSec)}</td>
                              <td className="p-2">{r.durationSec.toFixed(2)}s</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === "channels" && (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => runTransform("mono", (d) => convertChannels(d, 1), "Downmixed to mono (1 channel).")}
                    className="min-h-[44px] px-4 rounded-xl border border-border bg-bg text-text text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Convert to Mono
                  </button>
                  <button
                    type="button"
                    onClick={() => runTransform("stereo", (d) => convertChannels(d, 2), "Converted to stereo (2 channels).")}
                    className="min-h-[44px] px-4 rounded-xl border border-border bg-bg text-text text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Convert to Stereo
                  </button>
                  <button
                    type="button"
                    onClick={() => runTransform("reverse", (d) => reverseAudio(d), "Reversed audio playback.")}
                    className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Reverse Audio
                  </button>
                </div>
              )}

              {tab === "join" && (
                <div className="space-y-3">
                  <p className="text-xs text-text-3">
                    Append another audio clip with matching sample rate ({workingData.sampleRate} Hz) to the end of the current track. Mono clips duplicate cleanly into stereo.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => joinInputRef.current?.click()}
                    className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Append Audio Clip</span>
                  </button>
                  <input
                    ref={joinInputRef}
                    type="file"
                    accept="audio/*,video/*"
                    onChange={handleJoinFile}
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {error && (
              <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
                {error}
              </div>
            )}
          </div>
        )}
      </EngineLoader>
    </div>
  );
}
