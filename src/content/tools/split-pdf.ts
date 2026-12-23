import { ToolContent } from '../../registry/types';

export const splitPdf: ToolContent = {
  detailedDescription: `
<p>The <strong>Split PDF</strong> tool extracts specific page ranges or splits every page of a PDF into individual documents completely inside your browser. Using <code>pdf-lib</code> dependency traversal inside a background Web Worker, it copies fonts, vector graphics, and embedded images into standalone valid PDFs with zero server uploads.</p>

<p>When a split operation yields a single extracted range (such as pages <code>1-3</code>), the tool downloads one standalone <code>.pdf</code> file immediately. When multiple ranges or individual-page mode generate multiple outputs, it automatically bundles every split part into a clean <code>.zip</code> archive via <code>fflate</code>.</p>
`,
  howTo: [
    "Select or drag a PDF document onto the upload drop zone to inspect its total page count.",
    "Keep individual-page mode unchecked to enter custom comma-separated page ranges (such as 1-3, 5, 7-9), or enable one-file-per-page splitting.",
    "Click Split PDF to copy each requested range safely inside a Web Worker.",
    "Save the resulting standalone PDF or bundled ZIP archive directly to your device.",
  ],
  examples: [
    {
      label: "Extract Executive Summary Chapter",
      input: "40-page AnnualReport.pdf; Range: 1-5",
      output: "Single AnnualReport-split.pdf containing pages 1–5",
      description: "Shares only key summary pages externally without leaking full financials.",
    },
    {
      label: "Divide Invoices by Page",
      input: "6-page combined invoices PDF; Split into individual pages checked",
      output: "converted ZIP archive holding page-1.pdf through page-6.pdf",
      description: "Separates combined printouts into individual invoice records.",
    },
    {
      label: "Create Two Custom Exhibits",
      input: "25-page brief; Ranges: 2-6, 14-18",
      output: "ZIP archive containing part-1.pdf and part-2.pdf",
      description: "Generates multiple isolated page-range files in one click.",
    },
  ],
  faq: [
    {
      question: "Are my PDFs uploaded during splitting?",
      answer: "No. PDF parsing, page copying, and ZIP archiving execute 100% locally in a browser Web Worker.",
    },
    {
      question: "Why might extracting 1 page produce a relatively large file?",
      answer: "Embedded fonts or shared background images used on that page must be copied into the extracted PDF so it renders faithfully.",
    },
    {
      question: "When do I get a PDF vs a ZIP download?",
      answer: "Entering a single range outputs a single .pdf file. Splitting into multiple ranges or every page outputs a compressed .zip bundle.",
    },
    {
      question: "Can I cancel a long multi-page split job?",
      answer: "Yes. Click Cancel while splitting is underway to abort worker execution cleanly.",
    },
    {
      question: "Can Split PDF process password-protected files?",
      answer: "Encrypted PDFs requiring an open password cannot be traversed until unlocked first.",
    },
  ],
  useCases: [
    "Extracting individual employee slips or certificates from combined batch PDFs.",
    "Pulling specific chapters out of bulky manuals before emailing.",
    "Isolating relevant exhibits cleanly offline.",
  ],
  commonErrors: [
    {
      error: "Invalid Page Range Notice",
      fix: "Ensure numbers sit between 1 and the document's total page count, formatted like 1-3, 5.",
    },
  ],
  alternatives: ["Merge PDF", "Remove PDF Pages", "Compress PDF"],
};
