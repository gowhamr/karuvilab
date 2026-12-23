import { ToolContent } from '../../registry/types';

export const removePages: ToolContent = {
  detailedDescription: `
<p>The <strong>Remove PDF Pages</strong> tool renders visual thumbnails of every page in your PDF so you can delete cover sheets, appendices, blank pages, or outdated sections right inside your browser before downloading a clean document.</p>

<p>Because deleting a page only needs structural pruning of the PDF's <code>/Kids</code> page tree inside a background Web Worker, KaruviLab preserves vector text crispness, links, and embedded graphics across every kept page without uploading private files to remote servers.</p>
`,
  howTo: [
    "Drop your PDF onto the upload panel to generate visual thumbnails for every page.",
    "Hover or focus any unwanted page card and click the Trash icon to remove it from the output.",
    "Optionally click the Rotate icon or drag remaining thumbnails to adjust order before saving.",
    "Click Remove Selected Pages to rebuild and download the trimmed PDF file locally.",
  ],
  examples: [
    {
      label: "Strip Terms & Cover Sheets",
      input: "12-page contract PDF; delete pages 1 and 12",
      output: "Clean 10-page PDF containing only the signed body clauses",
      description: "Eliminates boilerplate cover/instruction pages before archiving.",
    },
    {
      label: "Clean Up Redundant Appendices",
      input: "30-page manual PDF; remove 6 legacy appendix sheets",
      output: "Smaller 24-page manual ready for client distribution",
      description: "Removes outdated sections without regenerating the document.",
    },
    {
      label: "Delete Accidental Scan Blanks",
      input: "Duplex-scanned document with alternating blank backs",
      output: "Continuous readable PDF with blank pages deleted",
      description: "Cleans duplex scanner output directly from visual thumbnails.",
    },
  ],
  faq: [
    {
      question: "Is my PDF uploaded to a server when removing pages?",
      answer: "No. Thumbnail rendering and page deletion happen 100% locally inside your browser.",
    },
    {
      question: "Does deleting pages reduce quality on kept pages?",
      answer: "No. Remaining pages are copied losslessly using pdf-lib without rasterizing text or vector art.",
    },
    {
      question: "Can I undo before exporting if I delete the wrong page?",
      answer: "Yes. Nothing alters your original file on disk—simply click Change File to reload the original PDF.",
    },
    {
      question: "What happens if I delete every page?",
      answer: "A valid PDF requires at least one page, so the tool prevents exporting an empty PDF and warns you first.",
    },
    {
      question: "When should I use Remove PDF Pages vs Split PDF?",
      answer: "Use Remove PDF Pages to visually spot and delete specific pages while keeping one file; use Split PDF to extract separate sub-documents by range.",
    },
  ],
  useCases: [
    "Removing sensitive signature or pricing pages before sharing sample proposals.",
    "Trimming extraneous instruction pages from downloaded shipping labels or forms.",
    "Cleaning multi-page scans before emailing.",
  ],
  commonErrors: [
    {
      error: "Encrypted PDF Locked",
      fix: "Unlock password-protected PDFs before deleting pages.",
    },
  ],
  alternatives: ["Split PDF", "Delete Blank Pages", "Reorder PDF Pages"],
};
