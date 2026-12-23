import { ToolContent } from '../../registry/types';

export const svgConverter: ToolContent = {
  detailedDescription: `
<p>The KaruviLab SVG to PNG Converter rasterizes vector <code>.svg</code> artwork into crisp, high-resolution PNG files right inside your browser. Operating 100% locally with zero uploads or tracking telemetry, it extracts native SVG dimensions from geometric <code>viewBox</code> and pixel attributes, lets you dial in exact target resolutions or quick 0.5×–4× multipliers, and renders clean transparent or colored backgrounds directly onto HTML5 Canvas.</p>

<p>Sharing icons, UI illustrations, and logos across slide decks, email clients, and app stores often requires fixed pixel assets rather than raw XML vector markup:</p>
<ul>
  <li><strong>Crisp Vector Rescaling:</strong> Updates target SVG geometry before canvas rasterization so 2×, 4×, and 4096 px exports stay razor-sharp instead of upscaling low-res bitmaps.</li>
  <li><strong>Aspect-Ratio Locking:</strong> Keeps original width-to-height proportions intact automatically, or unlocks both axes when custom framing is required.</li>
  <li><strong>Transparent &amp; Backdrop Presets:</strong> Export PNGs with full alpha transparency or fill behind icons with solid White, Black, Dark Gray, or Slate backgrounds.</li>
</ul>
`,
  howTo: [
    "Drop or upload any vector .svg file from your device.",
    "Adjust Width and Height in pixels, or click a Scale Multiplier (0.5×, 1×, 2×, 4×) or Preset Width (512px–4096px).",
    "Choose Transparent or a solid background swatch under Canvas Background.",
    "Click Download PNG to save your rasterized asset locally.",
  ],
  faq: [
    {
      question: "Why does scaling an SVG to 4× here stay sharp instead of turning blurry?",
      answer: "Instead of enlarging already-rasterized pixels, the converter sets the vector SVG's output dimensions before browser rasterization so paths and curves re-render cleanly at the target pixel grid.",
    },
    {
      question: "Does SVG to PNG preserve transparent backgrounds?",
      answer: "Yes. With Transparent selected under Canvas Background, empty areas outside shapes keep full 8-bit alpha transparency in the exported PNG.",
    },
    {
      question: "What happens if my SVG file lacks explicit width and height attributes?",
      answer: "The parser inspects the SVG viewBox attribute to recover natural proportions, falling back cleanly to 800×800 px when neither viewBox nor dimensions are declared.",
    },
    {
      question: "Why should I watch canvas size limits on huge scales?",
      answer: "Dimensions above browser texture limits (capped up to 16384 px cleanly) require substantial graphics memory; sticking to 512–4096 px keeps exports fast on both desktop and mobile.",
    },
    {
      question: "Are my proprietary brand logos uploaded to KaruviLab?",
      answer: "No. Vector parsing and PNG canvas encoding run strictly offline inside browser memory.",
    },
  ],
  useCases: [
    "Converting website SVG logos into high-DPI transparent PNGs for pitch decks and email signatures.",
    "Generating crisp 512px and 1024px app icons from clean source vector artwork.",
    "Adding a solid white or dark slate backdrop behind transparent SVG badges for social shares.",
    "Batch-free one-off asset conversion without booting heavy vector illustration software.",
  ],
  examples: [
    {
      label: "4× High-DPI Brand Logo",
      input: "SVG viewBox 0 0 256 256 | Scale: 4× | Background: Transparent",
      output: "1024 × 1024 transparent PNG exported locally",
      description: "Scales clean vector curves into retina-ready alpha PNG assets.",
    },
    {
      label: "Dark-Mode Icon on White Card",
      input: "SVG: 120 × 120 | Preset Width: 512px (Locked) | Background: White (#ffffff)",
      output: "512 × 512 PNG on solid white canvas",
      description: "Avoids transparent dark paths disappearing on dark email backgrounds.",
    },
    {
      label: "Wide Illustration Social Export",
      input: "SVG: 16:9 hero illustration | Preset Width: 2048px",
      output: "2048 × 1152 PNG preserving exact 16:9 aspect ratio",
      description: "Crisp presentation graphics ready for documentation or blog posts.",
    },
  ],
  commonErrors: [
    {
      error: "External Google Fonts or Linked Images Missing Inside Exported PNG",
      fix: "Browser security sandboxes block external network assets inside serialized SVG images—convert text to outlines or embed fonts/assets inline before rasterizing.",
    },
    {
      error: "Unintended Stretching After Unlocking Aspect Ratio",
      fix: "Keep Locked Ratio enabled unless you intentionally want non-uniform scaling.",
    },
  ],
  alternatives: ["Image Converter", "Image Resizer", "WebP Converter"],
};
