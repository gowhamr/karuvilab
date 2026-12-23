import { ToolContent } from '../../registry/types';

export const evenPagesExtractor: ToolContent = {
  detailedDescription: `
The **Even Pages Extractor** isolates every even-numbered page (2, 4, 6, and so on) from your PDF document and saves them into a new PDF directly in your browser.

It is especially helpful when working with double-sided booklets, separating back-of-sheet scans produced by single-sided (simplex) feeders, or pulling alternating answer-key or worksheet pages from a combined packet.

All page counting, thumbnail preview rendering, and PDF extraction run locally inside your browser Web Workers, so confidential documents never leave your device.
`,
  howTo: [
    "**Step 1:** Drop or select a multi-page PDF document from your device.",
    "**Step 2:** The tool automatically identifies all even-numbered pages (Pages 2, 4, 6, ...) and previews them.",
    "**Step 3:** Optionally uncheck or toggle any specific even page you want to omit from the final output.",
    "**Step 4:** Click 'Extract Even Pages' to create and download a PDF containing only the selected even pages."
  ],
  faq: [
    {
      question: "Are my PDF documents uploaded to a server?",
      answer: "No. Page inspection, thumbnail rendering, and PDF extraction happen 100% locally in your browser."
    },
    {
      question: "What happens if I upload a 1-page PDF?",
      answer: "A 1-page PDF has no even-numbered pages (only Page 1), so the tool alerts you that no even pages exist to extract."
    },
    {
      question: "Can I exclude one or two specific even pages before downloading?",
      answer: "Yes. Even pages are pre-selected automatically, and you can toggle individual pages on or off before exporting."
    },
    {
      question: "Does extracting even pages preserve original text and resolution?",
      answer: "Yes. Pages are copied structurally with pdf-lib inside a Web Worker, keeping fonts, vectors, and embedded images intact."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Once loaded, extracting even pages works completely offline."
    }
  ],
  useCases: [
    "Separating reverse-side scans from a duplex document stack",
    "Extracting alternating worksheet answer pages or double-page spreads",
    "Splitting alternating bilingual or paired-page layouts"
  ],
  examples: [
    { label: "10-Page Duplex Packet", input: "Pages 1–10", output: "5-page PDF (Pages 2, 4, 6, 8, 10)", description: "Automatically isolates all even-numbered pages in one click." },
    { label: "Student Worksheet + Answer Key", input: "8-page alternating Q&A PDF", output: "4-page Answer Key PDF (Pages 2, 4, 6, 8)", description: "Pulls every even-numbered answer sheet out of the combined packet." },
    { label: "Selective Even Extraction", input: "6-page PDF with Page 4 unchecked", output: "2-page PDF (Pages 2 and 6)", description: "Pre-selects even pages and lets you toggle off any unneeded page." }
  ]
};
