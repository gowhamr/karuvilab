import { ToolContent } from '../../registry/types';

export const pdfToWordContent: ToolContent = {
  detailedDescription: `
<p>The <strong>PDF to Word</strong> converter extracts selectable text lines directly from text-based PDF documents and packages them into editable <code>.docx</code> Word files inside your browser. Sensitive resumes, research papers, and business drafts remain strictly on your device.</p>

<p>Under the hood, a background Web Worker uses <code>PDF.js</code> coordinate grouping to reconstruct reading lines across every page and assembles standard Office Open XML paragraphs using <code>docx</code>. If a PDF contains scanned images without an embedded Unicode text layer, the tool notifies you cleanly rather than generating an empty Word document.</p>

<h3>Key Engineering Behavior</h3>
<ul>
  <li><strong>Plain Paragraph Reconstruction:</strong> Preserves text content and clean per-page section breaks inside Word without transmitting raw bytes externally.</li>
  <li><strong>Copy Text or Export .docx:</strong> Review extracted text immediately in the browser, copy it to clipboard, or download a formatted <code>.docx</code> file.</li>
</ul>
`,
  howTo: [
    "Select a text-based PDF file using the drop zone.",
    "Click Extract PDF Text to run coordinate-based text extraction inside a local Web Worker.",
    "Review the extracted page count and inspect the text preview box for accuracy.",
    "Copy the extracted text directly or click Download .docx to build and save a Word document.",
  ],
  examples: [
    {
      label: "Edit an Old Resume",
      input: "2-page text-based Resume.pdf",
      output: "Editable Resume.docx with clean paragraphs per page",
      description: "Recovers text quickly when the original Word draft is lost.",
    },
    {
      label: "Extract Clauses from a Policy Draft",
      input: "12-page compliance policy PDF",
      output: "Plain-text review in browser + downloadable .docx",
      description: "Extracts sections locally without risking leakage on cloud converters.",
    },
    {
      label: "Detect Scanned Image PDFs Safely",
      input: "Camera-scanned paper receipt PDF (no text layer)",
      output: "Explicit alert explaining no embedded text layer was found",
      description: "Prevents silently downloading blank documents when OCR is required.",
    },
  ],
  faq: [
    {
      question: "Is this PDF to Word converter free and unlimited?",
      answer: "Yes. Extraction runs locally in your browser with no account, watermark, or file-count cap.",
    },
    {
      question: "Does it work offline?",
      answer: "Yes. Once loaded, PDF parsing and .docx packaging happen offline using local browser workers.",
    },
    {
      question: "Are complex tables, embedded fonts, and multi-column styles preserved verbatim?",
      answer: "No. This lightweight converter reconstructs text lines and page sections into clean editable paragraphs; intricate magazine layouts or styled tables will simplify to plain paragraphs.",
    },
    {
      question: "Can I convert scanned image-only PDFs with this tool?",
      answer: "Only PDFs with an embedded Unicode text layer yield editable text. Scanned image-only PDFs do not run through an OCR engine here and trigger an explicit warning instead.",
    },
    {
      question: "Do my documents leave my computer?",
      answer: "Never. Extraction and OOXML .docx assembly stay 100% inside browser memory.",
    },
  ],
  useCases: [
    "Recovering editable copy from text-based reports when source files are misplaced.",
    "Copying clean multi-page PDF text into Word with zero server exposure.",
    "Checking whether a PDF contains real selectable text versus an un-OCRed scan.",
  ],
  commonErrors: [
    {
      error: "No Selectable Text Layer Found",
      fix: "If the PDF came from a scanner or screenshot with no OCR text layer, extract images with PDF to Image and run a dedicated OCR utility first.",
    },
  ],
  alternatives: ["Word to PDF", "PDF to Image", "PDF to Text"],
};
