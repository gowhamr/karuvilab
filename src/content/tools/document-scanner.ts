import { ToolContent } from '../../registry/types';

export const documentScanner: ToolContent = {
  detailedDescription:
    "Turn your device camera or existing photos into crisp, multi-page PDF documents locally in your browser. Capture single pages in Document mode or two-page open spreads in Book mode with an adjustable spine split and reading order. Fine-tune four corner handles for planar perspective correction, apply automatic or manual deskew, enhance readability with Magic Color, Grayscale, or adaptive B&W Text thresholding, reorder pages, and export to PDF with zero server uploads.",
  howTo: [
    "Choose Single Document mode or Book (2-Page Split) mode, then start your live camera or switch to Upload Photos.",
    "Capture each page or spread (or drop photos) and adjust the 4 corner handles to frame the paper edges.",
    "Select an enhancement filter (Magic Color, B&W Text, Grayscale, or Original) and toggle Auto-Deskew or manual tilt correction.",
    "Review and reorder your scanned pages, choose A4, Letter, or Fit Page layout, and click Export to PDF.",
  ],
  faq: [
    {
      question: "Are camera frames or scanned documents uploaded to any server?",
      answer:
        "No. Live camera streams via getUserMedia, perspective warping, adaptive thresholding, and pdf-lib PDF packaging all run locally in your browser memory and Web Workers.",
    },
    {
      question: "How does Book (2-Page Split) mode work?",
      answer:
        "When scanning an open book spread, the tool applies perspective correction to the whole spread and then splits it vertically along your chosen spine ratio (35%–65%) into two separate pages in Left-to-Right or Right-to-Left reading order.",
    },
    {
      question: "What happens if camera permission is denied or my device has no webcam?",
      answer:
        "You can switch directly to Upload Photos or use the Native Camera / Photo picker button to capture or select images from your phone or computer without live camera streaming.",
    },
    {
      question: "Which filter is best for receipts and printed text?",
      answer:
        "B&W Text uses local adaptive thresholding to turn shadowed paper pure white and ink crisp black. Magic Color keeps highlights and stamps visible while evening out uneven lighting.",
    },
    {
      question: "How is this different from the Image to PDF tool?",
      answer:
        "Image to PDF focuses on quickly combining existing image files as-is. Document & Book Scanner adds live camera capture, 4-corner perspective correction, deskewing, 2-page book splitting, and document scan filters.",
    },
  ],
  useCases: [
    "Scanning multi-page handwritten notes, contracts, and forms with a phone or laptop camera",
    "Digitizing open book spreads into individual ordered PDF pages",
    "Cleaning up skewed receipts and invoices photographed under uneven desk lighting",
    "Converting batches of whiteboard or textbook photos into a clean printable PDF",
  ],
  examples: [
    {
      label: "Single Receipt Scan",
      input: "Angled phone photo of a paper receipt",
      output: "Perspective-warped B&W Text A4 PDF",
      description: "Aligns the 4 corners, removes desk shadows, and exports a crisp page.",
    },
    {
      label: "Open Textbook Spread",
      input: "Two-page book photo in Book mode",
      output: "Two separate ordered pages split at spine",
      description: "Crops the full spread and splits along the adjustable gutter ratio.",
    },
    {
      label: "Multi-Page Notes Batch",
      input: "Multiple uploaded notebook photos",
      output: "Reordered multi-page PDF with Magic Color",
      description: "Batch-enhances photos and compiles them into one downloadable PDF.",
    },
  ],
  commonErrors: [
    {
      error: "Camera permission was denied",
      fix: "Click the camera icon in your browser address bar to allow access for this site, then click Retry, or switch to Upload Photos.",
    },
    {
      error: "Edges were cropped slightly off",
      fix: "Drag any of the 4 corner handles (or focus a handle and use arrow keys) before clicking Apply & Add Page.",
    },
  ],
  alternatives: ["Adobe Scan", "Microsoft Lens", "CamScanner"],
};
