import { ToolContent } from '../../registry/types';

export const rotatePdfContent: ToolContent = {
  detailedDescription: `
<p>The <strong>Rotate PDF</strong> tool updates the <code>/Rotate</code> orientation attribute on all pages or individual pages of a PDF by <strong>90° CW</strong>, <strong>180°</strong>, <strong>270° CW</strong>, or <strong>−90° CCW</strong> locally inside your browser.</p>

<p>Because PDF rotation updates dictionary metadata rather than re-encoding pixels, vector typography, hyperlinks, and image detail stay 100% lossless—making batch or per-page orientation fixes fast and private with zero server uploads.</p>
`,
  howTo: [
    "Drop your PDF document into the file selector to inspect its page count cleanly.",
    "Keep 'Rotate all pages by the same angle' checked for uniform rotation, or uncheck it to inspect and click individual page thumbnails.",
    "Choose 90° CW, 180°, 270° CW, or −90° CCW (or click individual page cards to step by +90°).",
    "Click Rotate & Download to apply orientation updates in a background worker and save your PDF.",
  ],
  examples: [
    {
      label: "Fix Upside-Down Scan",
      input: "5-page contract scanned upside down; Mode: Rotate all pages 180°",
      output: "All 5 pages upright and readable with identical text clarity",
      description: "Updates orientation flags across the entire document in milliseconds.",
    },
    {
      label: "Rotate Only Page 3 Chart",
      input: "Uncheck Rotate all -> click Page 3 once to set 90°",
      output: "Only Page 3 rotates 90° clockwise; all other pages remain 0°",
      description: "Mixed portrait/landscape fix with live page thumbnail preview.",
    },
    {
      label: "Turn Sideways Phone Receipt",
      input: "1-page receipt saved sideways; choose −90° (CCW)",
      output: "Upright portrait PDF receipt",
      description: "Fast single-page orientation fix completely offline.",
    },
  ],
  faq: [
    {
      question: "Are my PDFs uploaded to rotate pages?",
      answer: "No. Everything runs locally inside a browser Web Worker using pdf-lib.",
    },
    {
      question: "Does rotating a PDF degrade image or text quality?",
      answer: "No. Rotation updates the PDF /Rotate flag without re-compressing embedded images or fonts.",
    },
    {
      question: "Can I rotate just one page instead of the whole document?",
      answer: "Yes. Uncheck 'Rotate all pages by the same angle' and click any individual page card to cycle its rotation in 90-degree increments.",
    },
    {
      question: "What happens if I click a page 4 times back to 0 degrees?",
      answer: "Pages start at 0° delta and wrap cleanly through 90°, 180°, 270°, and back to 0° with zero unintended rotation.",
    },
    {
      question: "Does Rotate PDF work offline?",
      answer: "Yes. Once loaded, it runs completely offline without internet access.",
    },
  ],
  useCases: [
    "Correcting upside-down or sideways pages from duplex document scanners.",
    "Adjusting embedded landscape spreadsheets inside portrait reports.",
    "Fixing rotated mobile camera receipts before submitting expenses.",
  ],
  commonErrors: [
    {
      error: "Encrypted PDF Error",
      fix: "Unlock password-protected PDFs before rotating pages.",
    },
  ],
  alternatives: ["Rotate Selected Pages", "Reorder PDF Pages", "Split PDF"],
};
