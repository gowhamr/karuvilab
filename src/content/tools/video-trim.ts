import { ToolContent } from '../../registry/types';

export const videoTrimContent: ToolContent = {
  detailedDescription: `
<p>The <strong>Video Trimmer</strong> lets you select custom start and end timestamps on local video files, preview your exact slice, and export a trimmed clip directly inside your browser via <code>captureStream()</code> and <code>MediaRecorder</code>—with zero server uploads or cloud processing queues.</p>

<p>Because trimming runs via real-time browser media stream recording, exports automatically adapt to codecs supported natively by your browser (typically portable <code>.webm</code> on Chrome/Firefox/Edge or <code>.mp4</code> where supported), ensuring unencrypted confidential footage never leaves your machine.</p>
`,
  howTo: [
    "Drop an MP4, WebM, or MOV video file onto the upload panel to load the interactive player.",
    "Drag the dual start and end timeline thumbs to mark your desired clip boundaries.",
    "Click Play Selection to preview the trimmed slice in place and verify timing.",
    "Click Record Trim to capture the clip locally in real time, then click Download Video once complete.",
  ],
  examples: [
    {
      label: "Trim Dead Intro Seconds from Screen Recording",
      input: "90s demo video; range: 0:08 to 1:15",
      output: "Clean 67-second trimmed WebM video saved privately offline",
      description: "Removes setup pauses at the start of tutorials cleanly.",
    },
    {
      label: "Extract Short Clip for Ticket Reports",
      input: "5-minute QA capture; select 12s reproduction window",
      output: "Focused 12s bug-repro video ready to attach to issue trackers",
      description: "Avoids sharing unnecessary desktop context in long recordings.",
    },
    {
      label: "Abort Mid-Recording Safely",
      input: "Click Cancel during recording or Change File to reset",
      output: "Stops MediaRecorder cleanly and releases Object URLs without errors",
      description: "Full lifecycle cleanup even on long clips.",
    },
  ],
  faq: [
    {
      question: "Are my video recordings uploaded to any external server?",
      answer: "No. Previewing, stream capture, and download run completely inside your local browser.",
    },
    {
      question: "Why does trimming run in real time and export as WebM in Chromium browsers?",
      answer: "Unlike server-side FFmpeg remuxers, browser-native trimming records the live playback stream through MediaRecorder and chooses the best locally supported mimeType (typically WebM VP9/VP8 or MP4 on Safari).",
    },
    {
      question: "Can I cancel recording before the clip finishes?",
      answer: "Yes. Click Cancel at any point while recording to halt capture immediately.",
    },
    {
      question: "Why must the selected duration be at least 0.2 seconds?",
      answer: "Ultra-short zero-length ranges cannot produce a valid media container header cleanly.",
    },
    {
      question: "Does Video Trimmer work offline?",
      answer: "Yes. Once loaded, all browser media recording APIs operate offline.",
    },
  ],
  useCases: [
    "Cutting short reproduction highlights from long QA screen recordings.",
    "Removing sensitive tails or awkward intros locally before sharing clips.",
    "Trimming private personal videos offline without third-party video SaaS accounts.",
  ],
  commonErrors: [
    {
      error: "MediaRecorder or captureStream Unsupported",
      fix: "Update to a modern desktop Chromium, Firefox, or Safari release that enables HTMLMediaElement.captureStream() and MediaRecorder.",
    },
  ],
  alternatives: ["Video Metadata Viewer", "GIF Creator", "Audio Converter"],
};
