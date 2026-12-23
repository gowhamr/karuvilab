import { ToolContent } from '../../registry/types';

export const webpConverter: ToolContent = {
  detailedDescription: `
<p>The KaruviLab WebP Converter transforms PNG, JPEG, HEIC, TIFF, BMP, and GIF images into web-optimized WebP files right inside your browser. Operating 100% locally with zero uploads or tracking telemetry, it leverages hardware-backed Canvas WebP encoding alongside real-time quality controls and instant file-size savings metrics to shrink media payloads without visual guesswork.</p>

<p>Replacing oversized PNG screenshots and unoptimized JPEGs with WebP dramatically speeds up Largest Contentful Paint (LCP) and lowers bandwidth costs:</p>
<ul>
  <li><strong>One-Click Quality Presets &amp; Fine Control:</strong> Choose Max Compress (60%), Balanced (80%), or High Quality (95%), or type any custom quality value from 1 to 100.</li>
  <li><strong>Alpha Transparency Support:</strong> Unlike JPEG, WebP preserves full transparent backgrounds when converting UI icons and PNG overlays.</li>
  <li><strong>Side-by-Side Comparison &amp; Byte Delta:</strong> View original dimensions and byte size alongside the live WebP preview and percentage size reduction before saving.</li>
</ul>
`,
  howTo: [
    "Drag and drop a PNG, JPEG, HEIC, TIFF, BMP, or GIF image onto the upload zone.",
    "Adjust the WebP Quality slider (or pick Max Compress 60%, Balanced 80%, or High Quality 95%).",
    "Check the side-by-side preview and WebP Output savings badge (for example, % Smaller).",
    "Click Download WebP Image to export your optimized .webp asset.",
  ],
  faq: [
    {
      question: "How much smaller is WebP compared to PNG and JPEG?",
      answer: "At Balanced 80% quality, WebP typically cuts photographic JPEG file sizes by 25–35% and shrinks non-flat PNG assets dramatically while preserving crisp edges.",
    },
    {
      question: "Does WebP keep transparent PNG backgrounds intact?",
      answer: "Yes. Browser Canvas WebP encoding retains the alpha transparency channel cleanly from transparent PNG sources.",
    },
    {
      question: "Why did a tiny already-compressed image end up slightly larger in WebP?",
      answer: "Very small icons or heavily pre-quantized JPEGs can occasionally grow slightly at 95% quality; drop to Balanced (80%) or Max Compress (60%) when optimizing minimal files.",
    },
    {
      question: "Which web browsers support WebP images today?",
      answer: "Every modern desktop and mobile browser—including Chrome, Safari, Edge, Firefox, Android Chrome, and iOS Safari—supports WebP natively.",
    },
    {
      question: "Are confidential product screenshots uploaded to any backend server?",
      answer: "No. Decoding and WebP encoding execute completely offline inside your browser.",
    },
  ],
  useCases: [
    "Shrinking heavy hero banners and product photos before publishing websites to boost Core Web Vitals.",
    "Converting transparent UI badges from bloated PNGs into lightweight WebP files.",
    "Preparing offline-converted assets directly from HEIC mobile photos or studio TIFFs.",
    "Checking real percentage size reductions across 60%, 80%, and 95% quality presets.",
  ],
  examples: [
    {
      label: "Hero Photo Optimization",
      input: "landing-hero.jpg (1.8 MB) | Preset: Balanced (80%)",
      output: "landing-hero.webp (~450 KB–600 KB) retaining crisp photographic detail",
      description: "Reclaims substantial bandwidth without visible JPEG ringing.",
    },
    {
      label: "Transparent UI Graphic",
      input: "feature-diagram.png (900 KB, alpha background) | Quality: 90%",
      output: "feature-diagram.webp with full alpha transparency preserved",
      description: "Ideal drop-in replacement for large PNG diagrams on dark or light cards.",
    },
    {
      label: "Mobile HEIC Snapshot to WebP",
      input: "IMG_2048.heic | Preset: Balanced (80%)",
      output: "IMG_2048.webp universally displayable across web CMS platforms",
      description: "Avoids desktop compatibility issues with Apple HEIC uploads.",
    },
  ],
  commonErrors: [
    {
      error: "Setting Quality to 100% Expecting Smallest Possible Files",
      fix: "Maxing out quality creates disproportionately large outputs—use 75%–85% for optimal visual quality vs byte size.",
    },
    {
      error: "Replacing Animated GIFs Expecting Animation Preservation",
      fix: "HTML5 Canvas extracts a single still frame cleanly; use dedicated animated WebP/GIF pipelines when multi-frame animation must be preserved.",
    },
  ],
  alternatives: ["Image Converter", "Image Compressor", "TIFF Converter"],
};
