import { ToolContent } from '../../registry/types';

export const videoMetadataContent: ToolContent = {
  detailedDescription: `
<p>The <strong>Video Metadata Viewer</strong> inspects local video files directly inside your browser using native HTML5 <code>&lt;video&gt;</code> metadata parsing—surfacing pixel dimensions, aspect ratio, duration, container MIME type, file size, and computed average total bitrate in seconds without uploading large footage files over the network.</p>

<p>Everything stays strictly local on your device, and you can copy the inspected metrics as formatted JSON for debugging media pipelines or verifying upload specs.</p>
`,
  howTo: [
    "Drop a local MP4, WebM, MOV, or browser-playable video onto the upload drop zone.",
    "Wait briefly while your browser reads container header metadata without uploading raw bytes.",
    "Review the Dimensions, Duration, File Size, Container, Aspect Ratio, and Avg. Total Bitrate cards.",
    "Click Copy JSON to copy the measured technical summary cleanly to your clipboard.",
  ],
  examples: [
    {
      label: "Verify Export Dimensions Before Upload",
      input: "product-demo-1080p.mp4 (45 MB)",
      output: "Dimensions: 1920 × 1080, Aspect Ratio: 1.78:1, Avg Bitrate & exact duration",
      description: "Confirms resolution and bitrate targets locally before publishing.",
    },
    {
      label: "Audit WebM vs MP4 Delivery Sizes",
      input: "hero-clip.webm",
      output: "MIME Type: video/webm, Size, Duration, and Average Total Bitrate in Mbps",
      description: "Calculates true average bitrate cleanly across video + audio payload.",
    },
    {
      label: "Export Specs as Structured JSON",
      input: "Loaded video file -> click Copy JSON",
      output: "JSON object with name, size, type, duration, width, height, and averageBitrateMbps",
      description: "Captures real measured browser fields with zero guessed codec strings.",
    },
  ],
  faq: [
    {
      question: "Are large video files uploaded to a server for inspection?",
      answer: "No. Metadata reading happens locally through a browser Object URL with zero remote uploads.",
    },
    {
      question: "Why does the summary report Container / MIME type instead of guessing H.264 vs HEVC codecs?",
      answer: "Standard browser HTML5 <video> APIs expose container MIME type, resolution, and duration directly without exposing internal bitstream FourCC codec IDs, so KaruviLab reports only verified measurements rather than guessing.",
    },
    {
      question: "How is Avg. Total Bitrate computed?",
      answer: "It computes exact average bits per second from measured file size in bytes and loaded video duration ((size × 8) / duration).",
    },
    {
      question: "Which video containers can be inspected?",
      answer: "Any container/codec supported by your current browser—typically MP4, WebM, MOV, and OGV.",
    },
    {
      question: "Does Video Metadata Viewer work offline?",
      answer: "Yes. Header inspection uses built-in browser media APIs and works offline once loaded.",
    },
  ],
  useCases: [
    "Checking 16:9 vs 9:16 video aspect ratio and pixel dimensions locally.",
    "Measuring average total Mbps bitrate before enforcing CDN budget limits.",
    "Exporting quick video telemetry summaries to JSON during QA tests.",
  ],
  commonErrors: [
    {
      error: "Container Metadata Decode Failure",
      fix: "If a browser cannot parse a specialized MKV or HEVC stream natively, test an MP4/WebM deliverable supported by your browser.",
    },
  ],
  alternatives: ["Video Trimmer", "Audio Converter", "Metadata Viewer"],
};
