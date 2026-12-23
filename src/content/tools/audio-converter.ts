import { ToolContent } from '../../registry/types';

export const audioConverterContent: ToolContent = {
  detailedDescription: `
<p>The <strong>Audio Converter</strong> transcodes local audio files cleanly between uncompressed <strong>WAV</strong> (PCM) and compressed <strong>MP3</strong> inside your browser with zero file uploads. Audio streams decode through your browser's Web Audio API and encode inside an isolated background Web Worker so UI controls stay smooth throughout long exports.</p>

<p>Because voice memos, podcast recordings, and client interviews never cross a remote network boundary, private recordings remain confidential on your device from selection through download.</p>
`,
  howTo: [
    "Drop an audio file (WAV, MP3, M4A, OGG, or browser-playable audio) onto the drop zone.",
    "Preview the loaded source waveform or playback controls to verify your clip.",
    "Choose MP3 (compact web-friendly size) or WAV (lossless PCM compatibility) under Target Format.",
    "Click Convert to MP3/WAV to encode inside a local worker and download the output file immediately.",
  ],
  examples: [
    {
      label: "Compress Studio WAV to Portable MP3",
      input: "interview-master.wav (42 MB) -> Target: MP3",
      output: "Compact MP3 audio file ready for messaging or podcast previews",
      description: "Reduces multi-megabyte PCM recordings offline without uploading sensitive interviews.",
    },
    {
      label: "Decode MP3 into Editing-Ready WAV",
      input: "voice-memo.mp3 -> Target: WAV",
      output: "Uncompressed PCM WAV file compatible with legacy hardware players and DAWs",
      description: "Provides standard uncompressed audio when hardware rejects compressed codecs.",
    },
    {
      label: "Cancel and Switch Mid-Conversion",
      input: "Large audio file processing -> click Cancel or Change File",
      output: "Clean abort and AudioContext cleanup with zero leaked memory",
      description: "Safely releases memory and stops worker execution anytime.",
    },
  ],
  faq: [
    {
      question: "Are my audio files uploaded to a server during conversion?",
      answer: "No. Web Audio decoding and WAV/MP3 worker encoding run 100% inside browser memory without external transfers.",
    },
    {
      question: "Which source audio formats can be loaded?",
      answer: "Any format your browser's native Web Audio decoder handles—including MP3, WAV, AAC/M4A, FLAC, and OGG on desktop browsers.",
    },
    {
      question: "When should I convert to WAV vs MP3?",
      answer: "Use MP3 for smaller file sizes and easy sharing, and WAV when downstream audio hardware or editors require uncompressed PCM frames.",
    },
    {
      question: "Does Audio Converter work offline?",
      answer: "Yes. Once loaded, worker encoders operate completely offline without network access.",
    },
    {
      question: "What file size limit applies?",
      answer: "Processing uses browser RAM during Web Audio decoding, so files under 50–100MB convert fastest depending on device memory.",
    },
  ],
  useCases: [
    "Converting podcast or voice notes quickly on Chromebooks and tablets offline.",
    "Exporting portable MP3 copies of confidential dictation without cloud upload risks.",
    "Decoding compressed browser audio into uncompressed WAV files for DAW import.",
  ],
  commonErrors: [
    {
      error: "Unable to Decode Audio Data",
      fix: "Confirm the file uses a codec supported by your browser's Web Audio engine and is not DRM-protected.",
    },
  ],
  alternatives: ["Video Trimmer", "Video Metadata Viewer", "Mic & Camera Tester"],
};
