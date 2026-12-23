import { ToolContent } from '../../registry/types';

export const wordToPdf: ToolContent = {
  detailedDescription: `
<p>The <strong>Word to PDF</strong> converter transforms <code>.docx</code> Microsoft Word files into clean, printable A4 PDF documents directly inside your browser. Confidential employment agreements, invoices, and notes never touch external cloud office servers.</p>

<p>Inside a background Web Worker, KaruviLab extracts paragraph text cleanly using <code>mammoth</code> and paginates wrapped lines onto standard A4 PDF pages via <code>pdf-lib</code> using built-in <strong>Times Roman</strong> typography—making conversion lightweight, deterministic, and completely offline-capable.</p>

<h3>Honest Scope of Browser Conversion</h3>
<ul>
  <li><strong>Text-Focused Clean Pagination:</strong> Preserves paragraph text and multi-page A4 flow clearly for reading, signing, and archiving.</li>
  <li><strong>Lightweight Offline Architecture:</strong> Avoids bundling multi-megabyte desktop font engines by wrapping WinAnsi-compatible text lines cleanly.</li>
</ul>
`,
  howTo: [
    "Drop a Microsoft Word (.docx) file onto the upload drop zone.",
    "Click Convert to PDF to extract paragraph text and lay out A4 pages inside a local Web Worker.",
    "Wait briefly for conversion completion (or click Cancel anytime during long files).",
    "Click Download PDF to save the generated document straight to your device.",
  ],
  examples: [
    {
      label: "Convert Policy Notes to Shareable PDF",
      input: "Internal-Guidelines.docx (4 pages of text)",
      output: "Cleanly paginated A4 Internal-Guidelines.pdf ready for email",
      description: "Shares readable notes as a universal PDF without exposing edits.",
    },
    {
      label: "Archive Written Contracts Locally",
      input: "ServiceAgreement.docx",
      output: "ServiceAgreement.pdf rendered 100% in browser memory",
      description: "Keeps sensitive client terms completely off cloud converter servers.",
    },
    {
      label: "Turn Study Outlines into Printable PDFs",
      input: "ExamRevisionNotes.docx",
      output: "Consistent A4 text PDF easy to annotate on tablets",
      description: "Fast offline document export without Microsoft Word installed.",
    },
  ],
  faq: [
    {
      question: "Are my Word documents uploaded to a server during conversion?",
      answer: "No. OOXML parsing and PDF generation execute completely locally inside browser Web Workers.",
    },
    {
      question: "Does this converter preserve complex Word tables, embedded images, and custom fonts?",
      answer: "This lightweight offline tool focuses on clean text extraction and A4 pagination using standard PDF Times Roman typography; complex tables, embedded photos, and custom desktop fonts are not preserved verbatim.",
    },
    {
      question: "What Word file formats are supported?",
      answer: "Modern .docx (Office Open XML) files are supported. Legacy binary .doc files should be saved as .docx first.",
    },
    {
      question: "Does Word to PDF work without an internet connection?",
      answer: "Yes. Once loaded, conversion works entirely offline.",
    },
    {
      question: "What happens if my .docx uses unsupported non-Latin symbols?",
      answer: "Characters outside PDF standard WinAnsi encoding are filtered cleanly so generation completes without throwing font-encoding errors.",
    },
  ],
  useCases: [
    "Sharing plain-text Word drafts as clean A4 PDFs safely offline.",
    "Generating printable PDF handouts from .docx files on Linux or Chromebook devices.",
    "Archiving written contracts locally without touching remote document servers.",
  ],
  commonErrors: [
    {
      error: "Empty or Unreadable Document Error",
      fix: "Ensure the uploaded file is a text-containing .docx document (not a blank file or image-only .docx).",
    },
  ],
  alternatives: ["PDF to Word", "Merge PDF", "Watermark PDF"],
};
