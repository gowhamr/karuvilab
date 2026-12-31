import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import ScreenMediaStudioClientWrapper from "./ScreenMediaStudioClientWrapper";

const toolId = "screen-media-studio";
const cat = CATEGORIES.find((c) => c.id === "media");

export const metadata: Metadata = generateToolMetadata(toolId);

const TOOL_CONTENT = {
  detailedDescription: `
Screen Media Studio bundles three everyday browser media workflows—**Screen Recording**, **Video to Animated GIF**, and **Audio Extraction**—into a single offline-capable workspace with **zero server uploads** and **no 30 MB \`ffmpeg.wasm\` download**.

### Why KaruviLab Skips \`ffmpeg.wasm\` Here
Traditional web video tools ship a compiled WebAssembly build of FFmpeg (often 25–35 MB before codecs) just to capture a screen clip, emit a short GIF, or save an audio track. On mobile connections or constrained devices that delay hurts Time to Interactive, swells service-worker caches, and increases peak RAM usage. Instead, this studio composes lightweight, already-bundled primitives and native browser APIs:

1. **Native \`MediaRecorder\` + \`getDisplayMedia()\`**: Captures your chosen screen, window, or browser tab directly into a hardware- or browser-encoded stream, with optional microphone capture via \`getUserMedia()\`. No third-party recording SDK or cloud relay sits in the middle.
2. **Canvas Seeking + \`gifenc\` Web Worker**: Steps through a short local video clip (1–15 seconds) on an offscreen \`<video>\` and \`<canvas>\`, extracts RGBA pixel buffers, transfers them to KaruviLab's Web Worker, and quantizes each frame to a 256-color GIF palette via \`gifenc\`.
3. **\`AudioContext.decodeAudioData()\` + \`encodeWav\` / \`lamejs\`**: Uses your browser's built-in container demuxer and codec decoders to produce planar \`Float32Array\` PCM samples, then encodes either lossless 16-bit signed RIFF/WAVE or 128 kbps MP3 inside a Web Worker.

### Real Tradeoffs & Format Boundaries
Skipping \`ffmpeg.wasm\` keeps the page fast and light, and it also defines clear, honest boundaries:

- **Screen Recording codecs**: MIME negotiation tries \`video/webm;codecs=vp9,opus\`, then \`video/webm;codecs=vp8,opus\`, then \`video/webm\`, then \`video/mp4\`. Chromium and Firefox typically record WebM, while Safari may select MP4. Recording always requires a secure context (HTTPS or \`localhost\`) and explicit user consent in the browser prompt.
- **Video → GIF length and memory**: Seeking frame-by-frame is ideal for short UI demos, bug reproductions, and reactions up to 15 seconds at 2–12 FPS and 240–640 px wide. Because uncompressed RGBA frames are transferred into the worker (for example, 420×236×4 bytes ≈ 396 KB per frame, or ~35 MB across 90 frames), longer HD videos are better handled by a native desktop encoder or dedicated video trimmer.
- **Audio Extraction codec support and RAM**: \`decodeAudioData()\` succeeds only for containers and codecs your browser natively decodes (such as MP4/AAC, WebM/Opus, MP3, WAV, or OGG) and holds decoded PCM audio in memory (~23 MB per minute for 48 kHz stereo \`Float32Array\` buffers). MP3 export via \`lamejs\` uses 128 kbps and encodes mono or the first two channels (L/R).

### Privacy & Local Processing
Every frame, audio sample, and recording stays in your browser's memory until you choose to download it or reset the tab. Switching tabs preserves your active state, and closing the page or resetting explicitly stops captured media tracks, aborts in-flight worker jobs, closes \`AudioContext\` instances, and revokes managed Blob URLs.
  `.trim(),
  howTo: [
    "Choose a mode from the top tab bar: Screen Recorder, Video → GIF, or Extract Audio.",
    "In Screen Recorder, optionally enable Include microphone, press Start Recording, select a tab/window/screen in the browser prompt, and use Pause, Resume, or Stop when finished.",
    "In Video → GIF, drop a local video clip, configure Start Time, Duration (1–15s), FPS (2–12), and Max Width (240–640px), then click Convert to GIF and download the previewed animation.",
    "In Extract Audio, drop a video or audio file, choose WAV (Lossless PCM) or MP3 (lamejs), run extraction, audition the result in the preview player, and download it.",
  ],
  useCases: [
    "Record a quick bug reproduction or product walkthrough directly in your browser without installing desktop capture software.",
    "Turn a 5-second screen recording or demo clip into a lightweight animated GIF for issue trackers, documentation, or pull requests.",
    "Pull a voice track or meeting audio out of a browser-playable MP4/WebM recording as a lossless WAV for editing in Audio Studio or a compact 128 kbps MP3 for sharing.",
    "Capture quick tutorials offline after initial page load without uploading sensitive internal screens or audio to third-party servers.",
  ],
  examples: [
    {
      label: "Bug Repro Walkthrough",
      input: "Screen Recorder · Display tab + optional mic · VP9/Opus",
      output: "Downloadable .webm clip recorded locally in memory",
      description: "Browser prompts for permission, tracks elapsed active time across pause/resume, and stops cleanly if you click the browser's Stop sharing button.",
    },
    {
      label: "PR Preview GIF",
      input: "demo.webm · Start 1.0s · Duration 5s · 6 FPS · 420px wide",
      output: "~30-frame 256-color animated .gif generated via gifenc worker",
      description: "Frame buffers are transferred to the worker with AbortController cancellation and zero ffmpeg.wasm overhead.",
    },
    {
      label: "Podcast Voice Track",
      input: "recording.mp4 · Extract Audio · MP3 (lamejs)",
      output: "128 kbps .mp3 previewable in browser and ready to download",
      description: "Decoded locally via AudioContext.decodeAudioData() and encoded off the main thread; pick WAV if you plan to edit further.",
    },
  ],
  commonErrors: [
    {
      error: "Screen capture requires HTTPS or localhost.",
      fix: "Open the site over HTTPS (or localhost during local development). Browsers block getDisplayMedia() on insecure HTTP origins.",
    },
    {
      error: "Unable to decode audio track or video file.",
      fix: "Check that the container and codec are supported natively by your browser (for example, MP4/H.264/AAC or WebM/VP8/VP9/Opus).",
    },
    {
      error: "GIF conversion feels slow or fails on a long clip.",
      fix: "Reduce Duration (keep clips ≤15s), lower FPS to 4–6, or drop Max Width to 320–420px to shrink frame buffer memory.",
    },
  ],
  faq: [
    {
      question: "Why doesn't this tool use ffmpeg.wasm?",
      answer:
        "Shipping ffmpeg.wasm adds tens of megabytes of WebAssembly download, slows startup on mobile networks, and consumes significant RAM. Reusing MediaRecorder, canvas seeking + gifenc, and AudioContext + lamejs keeps the tool fast, lightweight, and consistent with KaruviLab's offline bundle budget.",
    },
    {
      question: "Why did my screen recording save as WebM instead of MP4?",
      answer:
        "The recorder negotiates the first format your browser's MediaRecorder supports, preferring WebM VP9/VP8 with Opus on Chromium and Firefox and falling back to MP4 when supported (such as on Safari).",
    },
    {
      question: "Can I convert a 2-minute movie into a GIF here?",
      answer:
        "No—GIF creation is intentionally capped at 15 seconds, 2–12 FPS, and 240–640 px width because uncompressed RGBA frames are buffered and quantized in memory before writing the GIF.",
    },
    {
      question: "Does extracting audio upload my video anywhere?",
      answer:
        "No. Audio decoding runs inside your browser via AudioContext.decodeAudioData(), and WAV/MP3 encoding runs inside a local Web Worker. Nothing leaves your device.",
    },
  ],
};

export default function ScreenMediaStudioPage() {
  return (
    <ToolShell
      title="Screen Recorder, Video to GIF & Audio Extractor"
      description="Record your screen with optional mic audio, convert short video clips to animated GIFs via gifenc, and extract lossless WAV or 128 kbps MP3 audio locally—without ffmpeg.wasm or server uploads."
      category={cat}
      toolId={toolId}
      content={TOOL_CONTENT}
    >
      <ScreenMediaStudioClientWrapper />

      <LearningHub title="Zero-FFmpeg Browser Media Pipelines">
        <LearningSection type="architecture" title="MediaRecorder Codec Negotiation">
          <p>
            <code>navigator.mediaDevices.getDisplayMedia()</code> captures a live{" "}
            <code>MediaStream</code> from your screen, window, or tab, optionally merged with a
            microphone stream from <code>getUserMedia()</code>. Before constructing{" "}
            <code>MediaRecorder</code>, the tool probes <code>MediaRecorder.isTypeSupported()</code>{" "}
            across VP9+Opus WebM, VP8+Opus WebM, generic WebM, and MP4 so the browser encodes using
            its native muxer rather than shipping software codecs.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Canvas Seeking & GIF Quantization">
          <p>
            GIF frames hold at most 256 indexed colors per frame. Instead of bundling FFmpeg, this
            tool seeks a hidden <code>&lt;video&gt;</code> element frame-by-frame, rasterizes each
            frame onto a scaled <code>&lt;canvas&gt;</code>, transfers raw RGBA buffers into a Web
            Worker, and runs <code>gifenc</code> palette quantization and frame writing off the main
            thread with full <code>AbortController</code> cancellation.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Memory & Codec Boundaries">
          <p>
            Audio extraction decodes containers through{" "}
            <code>AudioContext.decodeAudioData()</code> into planar <code>Float32Array</code> PCM
            channels (~23 MB per minute at 48 kHz stereo). That means unsupported containers (such as
            some MKV/AC-3 files) cannot be demuxed in browsers without an external codec, and MP3
            output via <code>lamejs</code> uses a fixed 128 kbps stereo/mono stream.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question:
                "Why does Screen Media Studio cap Video → GIF conversion at 15 seconds and 640px width?",
              options: [
                "Because MediaRecorder stops after 15 seconds automatically",
                "Because uncompressed RGBA frame buffers are extracted in memory before gifenc palette quantization",
                "Because browsers forbid GIF images wider than 640px",
                "Because AudioContext limits canvas resolution",
              ],
              correctIndex: 1,
              explanation:
                "Extracting raw RGBA frames via canvas seeking and buffering them for worker-side gifenc quantization scales quickly in RAM; capping duration, FPS, and width keeps conversions responsive on everyday devices.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
