import { ToolContent } from '../../registry/types';

export const aiPdfCleanupContent: ToolContent = {
  detailedDescription: `
<p>AI Document Intelligence &amp; PDF Cleanup enhances scanned document images directly in your browser using adaptive luminance thresholding to boost text contrast and whiten faded paper backgrounds.</p>

<p>Scanned receipts, invoices, and photographed pages often suffer from uneven lighting and low-contrast gray backgrounds. This tool processes your image locally in the browser, computes an enhanced high-contrast version, and lets you inspect the result with an interactive before/after comparison slider before downloading a clean PNG.</p>

<p>Because all pixel processing happens locally in your browser without server uploads, confidential records, receipts, and handwritten notes stay strictly on your device.</p>
`,
  howTo: [
    "<strong>Upload Document Image:</strong> Select or drop a scanned PNG, JPEG, or WebP document image.",
    "<strong>Adjust Enhancement Settings:</strong> Toggle Text Contrast Boost and choose your preferred execution backend.",
    "<strong>Inspect Before &amp; After:</strong> Drag the split comparison slider across the preview to compare the original scan with the enhanced output.",
    "<strong>Download Enhanced PNG:</strong> Click 'Download Enhanced Document' to save the cleaned image locally."
  ],
  faq: [
    { question: "Are confidential documents uploaded to any server?", answer: "No. All image enhancement and preview rendering happen 100% locally in your browser with zero server transmission." },
    { question: "What file formats are supported?", answer: "You can upload scanned document images in PNG, JPEG, or WebP format and export the enhanced result as a high-quality PNG. For multi-page camera scanning and PDF export, use the Document & Book Scanner tool." },
    { question: "How does Text Contrast Boost work?", answer: "It computes each pixel's average RGB luminance, pulls lighter paper background pixels toward pure white (255), and darkens ink pixels to sharpen readability." },
    { question: "Can I compare the original and enhanced versions before downloading?", answer: "Yes. The interactive split-view comparison slider lets you scrub across the image to verify legibility before exporting." },
    { question: "Does this tool work offline?", answer: "Yes. Once loaded, all enhancement controls and PNG export run locally without an internet connection." }
  ],
  examples: [
    { label: "Faded Receipt Scan", input: "Low-contrast gray receipt photo", output: "High-contrast white-background PNG", description: "Brightening washed-out paper backgrounds so thermal receipt text is easier to read." },
    { label: "Photographed Contract Page", input: "Dimly lit document snapshot", output: "Crisp contrast-boosted PNG", description: "Separating dark ink strokes from uneven gray shading." },
    { label: "Handwritten Study Notes", input: "Soft pencil or pen scan", output: "Sharpened black-and-white note image", description: "Improving readability for archival reference or printing." }
  ]
};

export default aiPdfCleanupContent;
