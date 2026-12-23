import { ToolContent } from '../../registry/types';

export const reversePages: ToolContent = {
  detailedDescription: `
<p>The <strong>Reverse PDF Pages</strong> tool flips the entire page order of any PDF document—turning <code>1, 2, 3 … N</code> into <code>N … 3, 2, 1</code>—automatically on upload inside your browser. It is ideal for fixing documents scanned backwards from an automatic document feeder or reversing chronological printouts.</p>

<p>Once uploaded, KaruviLab automatically stages your pages in reversed order so you can visually verify thumbnails, fine-tune individual positions by dragging if needed, and export the reversed PDF privately via a local Web Worker.</p>
`,
  howTo: [
    "Drop or select the PDF whose pages are ordered backwards.",
    "Verify the automatically reversed thumbnail grid shown in Reversed Page Preview.",
    "Optionally drag individual cards, rotate pages, or toggle Reverse Order to inspect changes before saving.",
    "Click Export Reversed PDF to serialize and download the reversed document cleanly.",
  ],
  examples: [
    {
      label: "Fix Back-to-Front ADF Scans",
      input: "20-page invoice stack scanned top-down in reverse order",
      output: "Pages restored automatically to correct 1→20 sequence",
      description: "Saves time versus manually dragging dozens of scanned sheets.",
    },
    {
      label: "Reverse Chronological Statements",
      input: "Bank or ledger PDF exported newest-first",
      output: "Oldest-to-newest chronological reading order",
      description: "Matches audit binder sequence requirements cleanly.",
    },
    {
      label: "Right-to-Left Booklet Prep",
      input: "8-page flyer ordered [8..1]",
      output: "Flipped [1..8] reading sequence",
      description: "Reverses page arrays losslessly with zero rasterization.",
    },
  ],
  faq: [
    {
      question: "Does Reverse PDF Pages flip all pages automatically?",
      answer: "Yes. As soon as you load a PDF, the page list is reversed from last to first automatically and previews every thumbnail before export.",
    },
    {
      question: "Will reversing pages degrade text sharpness or image resolution?",
      answer: "No. Page objects are copied into the reversed order via pdf-lib without re-compressing graphics.",
    },
    {
      question: "Can I make small manual tweaks after reversing?",
      answer: "Yes. You can drag any thumbnail to adjust positions or click Rotate/Remove on individual pages prior to exporting.",
    },
    {
      question: "Is my document uploaded anywhere?",
      answer: "No. Everything runs locally inside your browser without network uploads.",
    },
    {
      question: "Can I cancel export on very large PDFs?",
      answer: "Yes. Click Cancel Processing while the worker is saving to abort safely.",
    },
  ],
  useCases: [
    "Correcting paper stacks scanned upside-backwards through a feeder.",
    "Converting newest-first exports into chronological audit binders.",
    "Reversing slide or booklet drafts locally offline.",
  ],
  commonErrors: [
    {
      error: "Encrypted PDF Needs Unlocking",
      fix: "Remove open passwords before loading encrypted PDFs.",
    },
  ],
  alternatives: ["Reorder PDF Pages", "Rotate PDF", "Split PDF"],
};
