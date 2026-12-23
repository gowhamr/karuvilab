import { ToolContent } from '../../registry/types';

export const superResolutionContent: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Image Upscaler enlarges PNG, JPEG, and WebP photos by 2× or 4× locally in your browser with a Web Worker pipeline, optional WebGPU/WASM execution backend controls, and an interactive before/after split comparison slider. Running 100% client-side with zero uploads or tracking telemetry, it keeps private photography and design assets strictly inside your browser session.</p>

<p><strong>Current Implementation Notice:</strong> The bundled ONNX model runs through the local worker pipeline to validate runtime inference end-to-end, while final pixel scaling currently renders using high-quality bicubic/Canvas interpolation (<code>imageSmoothingQuality: 'high'</code>) rather than neural texture hallucination. You get fast, smooth 2× and 4× resolution scaling without external cloud queues or privacy exposure.</p>

<ul>
  <li><strong>2× and 4× Resolution Scaling:</strong> Switch upscale factor before or after loading an image to compare file sharpness and proportions instantaneously.</li>
  <li><strong>Worker-Offloaded Processing:</strong> Runs canvas resizing and ONNX worker execution asynchronously with AbortSignal cancellation so your UI tab never freezes.</li>
  <li><strong>Interactive Split Slider &amp; PNG Export:</strong> Drag the before/after comparison scrubber and download the enlarged output cleanly as PNG.</li>
</ul>
`,
  howTo: [
    "Drop or select a PNG, JPEG, or WebP image in the upload zone.",
    "Select 2x Scale or 4x Scale (or switch after previewing to re-run scaling automatically).",
    "Optionally inspect backend settings (Auto, WebGPU, or WASM) and wait for local worker processing to complete.",
    "Drag the before/after comparison slider and click Download PNG to save your upscaled image.",
  ],
  faq: [
    {
      question: "Does the current Image Upscaler synthesize AI-hallucinated textures or use interpolation?",
      answer: "Currently, the final rendered output canvas uses high-quality smooth Canvas resampling (imageSmoothingQuality: 'high') at 2× or 4× target pixel dimensions while exercising the local ONNX runtime pipeline.",
    },
    {
      question: "Are my photos uploaded to external GPU servers?",
      answer: "No. Everything runs inside your local browser memory and dedicated Web Workers with zero uploads.",
    },
    {
      question: "Can I switch between 2× and 4× after uploading an image?",
      answer: "Yes. Clicking 2x Scale or 4x Scale after upload automatically triggers a fresh upscale pass at the newly chosen factor.",
    },
    {
      question: "What image formats can I enlarge?",
      answer: "You can upload standard browser image formats including PNG, JPEG, and WebP, and export results as high-resolution PNG files.",
    },
    {
      question: "Does it work offline after the model and scripts are cached?",
      answer: "Yes. Once loaded and cached locally in IndexedDB/Cache Storage, upscaling runs cleanly offline.",
    },
  ],
  useCases: [
    "Resizing small UI icons and thumbnails cleanly by 2× or 4× for presentations.",
    "Preparing higher-pixel-dimension PNG drafts locally without third-party cloud uploads.",
    "Comparing scaled sharpness against source dimensions with the split slider.",
    "Exporting confidential internal assets inside air-gapped or private browser sessions.",
  ],
  examples: [
    {
      label: "2× Thumbnail Enlargement",
      input: "400×300 PNG screenshot | Scale: 2×",
      output: "800×600 PNG output with interactive split preview",
      description: "Doubles width and height cleanly in local browser memory.",
    },
    {
      label: "4× High-Resolution Canvas Export",
      input: "500×500 square avatar | Scale: 4×",
      output: "2000×2000 PNG exported as avatar-4x-upscaled.png",
      description: "Quadruples pixel grid resolution for print or large slides.",
    },
    {
      label: "Quick Scale Comparison",
      input: "Toggle from 4× down to 2× after initial render",
      output: "Automatically re-renders 2× preview with updated badge",
      description: "Lets you pick the cleanest tradeoff between dimensions and file weight.",
    },
  ],
  commonErrors: [
    {
      error: "Upscaling Huge 4K+ Photos by 4× Causing Memory Exhaustion",
      fix: "A 4000×3000 photo scaled 4× reaches 16000×12000 pixels (~768 MB raw RGBA). Keep source images compact or use 2× for large photos.",
    },
    {
      error: "Expecting Generative De-Blurring on Severely Pixelated Photos",
      fix: "High-quality smoothing avoids jagged nearest-neighbor edges, though extreme blur cannot reconstruct lost camera sensor detail.",
    },
  ],
  alternatives: ["Image Resizer", "Image Compressor", "Image Converter", "WebP Converter"],
};

export default superResolutionContent;
