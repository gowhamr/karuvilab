import { ToolContent } from '../../registry/types';

export const pdfToImageContent: ToolContent = {
  detailedDescription: `
<p>The <strong>PDF to Image</strong> converter renders pages from any PDF document into crisp <strong>JPG</strong> or <strong>PNG</strong> images locally inside your browser. Adhering to KaruviLab's strict Zero-Server-Upload architecture, your contracts, slide decks, and scanned records never touch an external server.</p>

<p>Powered by Mozilla's <code>PDF.js</code> Web Worker engine and an off-screen HTML5 Canvas 2D renderer, the tool rasterizes vector text, font glyphs, shapes, and embedded bitmaps at 2x resolution so diagrams and fine print stay sharp on high-DPI displays.</p>

<h3>Choosing Between PNG and JPG Export</h3>
<ul>
  <li><strong>PNG:</strong> Lossless raster output ideal for screenshots, UI diagrams, sharp typography, and slide graphics.</li>
  <li><strong>JPG (JPEG):</strong> Compact lossy compression ideal for photography-heavy brochures, quick email attachments, and web previews.</li>
</ul>
`,
  howTo: [
    "Choose your target output image format (JPEG or PNG) in the Conversion Settings panel.",
    "Drop a PDF file onto the upload zone or click to browse a local PDF document.",
    "Click Convert to Images to rasterize each PDF page at 2x resolution inside your browser.",
    "Review the rendered page gallery and download individual images or click Download All to package multi-page outputs as a ZIP archive.",
  ],
  examples: [
    {
      label: "Convert Slide Deck to Social Images",
      description: "Exports every slide from a PDF presentation as PNG assets ready to attach to posts.",
      input: "8-page pitch deck PDF, Format: PNG",
      output: "8 high-resolution PNG images + 1-click ZIP bundle",
    },
    {
      label: "Create Receipt Previews for Expense Apps",
      description: "Turns a PDF receipt into a lightweight JPEG image accepted by upload portals.",
      input: "1-page invoice receipt PDF, Format: JPEG",
      output: "Single page-1.jpg image ready for direct download",
    },
    {
      label: "Extract Printable Poster Pages",
      description: "Converts a multi-page newsletter PDF into individual image proofs for editorial review.",
      input: "4-page newsletter PDF, Format: PNG",
      output: "4 PNG files inside converted-pages.zip",
    },
  ],
  faq: [
    {
      question: "Are my documents uploaded to a server to convert to images?",
      answer: "No. Rendering and ZIP compression happen completely inside your browser memory using local Web Workers and HTML5 Canvas.",
    },
    {
      question: "Does PDF to Image work offline?",
      answer: "Yes. Once the tool page has loaded, you can convert PDF pages offline without any internet connection.",
    },
    {
      question: "Which output format should I choose: PNG or JPEG?",
      answer: "Pick PNG for crisp diagrams, forms, and text-heavy pages with zero compression artifacts. Pick JPEG when smaller file sizes matter more than lossless edges.",
    },
    {
      question: "Can I cancel conversion on a large PDF?",
      answer: "Yes. Click Cancel while rendering is in progress to abort remaining page rasterization immediately.",
    },
    {
      question: "How does multi-page downloading work?",
      answer: "Single-page PDFs download directly as one image file, while multi-page conversions are zipped in a background Web Worker when you click Download All.",
    },
  ],
  useCases: [
    "Sharing individual PDF brochure or flyer pages cleanly on social platforms that block PDF uploads.",
    "Archiving rendered proof pages as portable PNGs for quick design review.",
    "Converting a receipt or certificate PDF into JPEG/PNG when portals reject PDF files.",
  ],
  commonErrors: [
    {
      error: "High Memory Usage on Massive Documents",
      fix: "Split 100+ page PDFs into smaller chunks with Split PDF before rasterizing at 2x resolution.",
    },
    {
      error: "Password-Protected PDF Fails to Open",
      fix: "Unlock the encrypted PDF first before converting its pages to PNG or JPEG.",
    },
  ],
  alternatives: ["Image to PDF", "Split PDF", "Compress PDF"],
};
