import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import AudioStudioClientWrapper from "./AudioStudioClientWrapper";

const toolId = "audio-studio";
const cat = CATEGORIES.find((c) => c.id === "media");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function AudioStudioPage() {
  return (
    <ToolShell
      title="Audio Studio & Waveform Editor"
      description="Inspect metadata, view peak waveforms, trim, join, fade, adjust gain, peak-normalize, reverse, remove silence, and export lossless 16-bit WAV completely offline."
      category={cat}
      toolId={toolId}
    >
      <AudioStudioClientWrapper />

      <LearningHub title="PCM Audio Buffers, dBFS Peak Levels, and RIFF/WAVE Encoding">
        <LearningSection type="architecture" title="Planar Float32 DSP Pipeline">
          <p>
            Modern browsers decode compressed audio (MP3, AAC/M4A, OGG, FLAC, or audio tracks
            inside browser-supported video containers) via <code>AudioContext.decodeAudioData()</code>{" "}
            into planar <code>Float32Array</code> channel buffers normalized between{" "}
            <code>-1.0</code> and <code>+1.0</code>. Every edit in this studio runs purely in{" "}
            <code>src/lib/audio-engine.ts</code> without mutating the original decoded buffer, so
            Reset always restores exact source samples.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Peak Normalization vs LUFS Loudness">
          <p>
            Peak normalization computes the single largest finite absolute sample magnitude across
            every channel and applies a uniform linear multiplier so that peak reaches your target
            dBFS ceiling (for example, <code>-1.0 dBFS</code>). It does <strong>not</strong> compute
            perceptual integrated loudness (LUFS / ITU-R BS.1770).
          </p>
          <p className="mt-2">
            Silence detection scans frame-by-frame for runs where every channel remains at or below
            your dBFS threshold for at least the minimum duration, preserving a configurable edge
            pad when removing silent spans so word attacks and tails are not clipped abruptly.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Memory Limits & Export Format">
          <p>
            Uncompressed 48 kHz stereo Float32 PCM uses ~23 MB per minute of audio in memory, and
            exports write a lossless 16-bit signed integer RIFF/WAVE file (~11.5 MB/min). Very long
            recordings may approach mobile RAM limits. Need a smaller MP3 output? Download the WAV
            and open it in KaruviLab&apos;s MP3 Audio Converter.
          </p>
          <p className="mt-2">
            Joining clips requires matching sample rates; video-audio extraction relies on your
            browser&apos;s built-in container demuxer/codec support.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "What does peak normalization to -1 dBFS guarantee?",
              options: [
                "Perceptual broadcast loudness of -14 LUFS",
                "The highest finite sample magnitude reaches -1 dBFS uniformly across channels",
                "Background noise is removed using AI",
                "Sample rate is resampled to 48 kHz",
              ],
              correctIndex: 1,
              explanation:
                "Peak normalization scales every channel by one uniform factor based on the maximum sample peak, not perceptual LUFS.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
